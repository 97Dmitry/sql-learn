package lab

import (
	"archive/tar"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"os/exec"
	"regexp"
	"strings"
	"time"

	"sqllearn/trainer/internal/platform"
)

const (
	postgresImage = "docker.io/library/postgres:18"
	ownerLabel    = "app.sql-learn.lab"
	dataDir       = "/var/lib/postgresql"
)

var (
	tokenPattern = regexp.MustCompile(`^[0-9a-f]{32}$`)
	dockerID     = regexp.MustCompile(`^[0-9a-f]{64}$`)
	errOwner     = errors.New("Тренажёр остановил операцию, поскольку не удалось подтвердить, что контейнер или том принадлежит этому профилю.")
	errDocker    = errors.New("Docker недоступен. Запусти Docker Engine или Docker Desktop в режиме Linux-контейнеров и обнови статус.")
)

// No Docker socket, project directory or host port is ever shared with the lab.
// Each operation resolves the local context once, then pins that exact endpoint.
type dockerCLI struct {
	binary, host string
	env          []string
}

func randomToken() string {
	var raw [16]byte
	rand.Read(raw[:])
	return hex.EncodeToString(raw[:])
}

func (d dockerCLI) command(ctx context.Context, args ...string) *exec.Cmd {
	if d.host != "" {
		args = append([]string{"--host", d.host}, args...)
	}
	cmd := exec.CommandContext(ctx, d.binary, args...)
	cmd.Env = d.env
	cmd.WaitDelay = 2 * time.Second
	platform.Isolate(cmd)
	return cmd
}

var errAbsent = errors.New("ресурс Docker отсутствует")

func (d dockerCLI) run(ctx context.Context, input io.Reader, args ...string) (string, error) {
	cmd := d.command(ctx, args...)
	cmd.Stdin = input
	var out, diagnostic bytes.Buffer
	cmd.Stdout, cmd.Stderr = &out, &diagnostic
	if err := cmd.Run(); err != nil {
		if ctx.Err() != nil {
			return "", errors.New("Операция Docker прервана. Обнови статус перед повтором.")
		}
		// Never pass daemon diagnostics or the contents of a container's Env to the UI.
		s := strings.ToLower(diagnostic.String())
		if strings.Contains(s, "no such volume") || strings.Contains(s, "no such container:") || strings.Contains(s, "no such image:") {
			return "", errAbsent
		}
		return "", errDocker
	}
	return strings.TrimSpace(out.String()), nil
}

func localEngine(host string) bool {
	return (strings.HasPrefix(host, "unix:///") || strings.HasPrefix(host, "npipe:////./pipe/")) &&
		!strings.ContainsAny(host, "\r\n?#!")
}

func connectDocker(ctx context.Context) (dockerCLI, string, error) {
	var d dockerCLI
	path, err := exec.LookPath("docker")
	if err != nil {
		return d, "", errors.New("Команда docker не найдена. Нужны локальный Docker Engine или Docker Desktop и доступ к Docker CLI.")
	}
	d.binary = path
	host := os.Getenv("DOCKER_HOST")
	if host == "" || os.Getenv("DOCKER_CONTEXT") != "" {
		host, err = d.run(ctx, nil, "context", "inspect", "--format", "{{.Endpoints.docker.Host}}")
		if err != nil {
			return d, "", err
		}
	}
	if !localEngine(host) {
		return d, "", errors.New("Лаборатория работает только с локальным Docker через Unix-сокет или именованный канал Windows. Удалённые подключения отключены.")
	}
	d.host = host
	for _, entry := range os.Environ() {
		key, _, _ := strings.Cut(entry, "=")
		switch strings.ToUpper(key) {
		case "DOCKER_CONTEXT", "DOCKER_HOST", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH", "DOCKER_TLS":
			continue
		}
		d.env = append(d.env, entry)
	}
	value, err := d.run(ctx, nil, "info", "--format", "{{.ID}} {{.OSType}}")
	if err != nil {
		return d, "", err
	}
	id, osType, ok := strings.Cut(value, " ")
	if !ok || id == "" || osType != "linux" {
		return d, "", errDocker
	}
	return d, id, nil
}

func (d dockerCLI) image(ctx context.Context) (string, error) {
	inspect := func() (string, error) {
		return d.run(ctx, nil, "image", "inspect", "--format", "{{json .}}", postgresImage)
	}
	text, err := inspect()
	if errors.Is(err, errAbsent) {
		if _, err = d.run(ctx, nil, "pull", postgresImage); err != nil {
			return "", errors.New("Не удалось скачать официальный образ postgres:18. Проверь доступ к Docker Hub и место на диске.")
		}
		text, err = inspect()
	}
	if err != nil {
		return "", err
	}
	var image struct {
		ID          string
		RepoDigests []string
		OS          string
	}
	if json.Unmarshal([]byte(text), &image) == nil && strings.HasPrefix(image.ID, "sha256:") && dockerID.MatchString(image.ID[7:]) && image.OS == "linux" {
		for _, ref := range image.RepoDigests {
			repo, digest, _ := strings.Cut(ref, "@sha256:")
			if (repo == "postgres" || repo == "docker.io/library/postgres" || repo == "library/postgres") && dockerID.MatchString(digest) {
				return image.ID, nil
			}
		}
	}
	return "", errors.New("Нужен официальный Linux-образ postgres:18 с digest из Docker Hub. Проверь локальный образ.")
}

func (d dockerCLI) create(ctx context.Context, r *resource, seed []byte) error {
	label := ownerLabel + "=" + r.Proof
	if seed != nil {
		if _, err := d.run(ctx, nil, "volume", "create", "--label", label, r.volume()); err != nil {
			return err
		}
	}
	c, exists, err := d.inspect(ctx, *r)
	if err != nil {
		return err
	}
	if !exists || c.ID != "" {
		return errOwner
	}
	id, err := d.run(ctx, nil, "create", "--name", r.name(), "--label", label, "--network=none",
		"--security-opt=no-new-privileges=true", "--memory=1g", "--shm-size=128m", "--pids-limit=256",
		"--mount", "type=volume,src="+r.volume()+",dst="+dataDir,
		"-e", "POSTGRES_DB=sql_learn", "-e", "POSTGRES_USER=sql_admin", "-e", "POSTGRES_PASSWORD="+randomToken(),
		r.Image, "postgres", "-c", "listen_addresses=127.0.0.1")
	if err != nil {
		return errors.New("Не удалось создать контейнер. Убедись, что на диске хватает места и для Docker выделен хотя бы 1 ГиБ памяти.")
	}
	if !dockerID.MatchString(id) {
		return errOwner
	}
	r.Container = id
	if seed == nil {
		return nil
	}
	// The same reviewed init files as in the browser, passed as data, without
	// bind mounts, user-controlled paths or a dependency on WSL path mapping.
	var buf bytes.Buffer
	t := tar.NewWriter(&buf)
	if err = t.WriteHeader(&tar.Header{Name: "00-course.sql", Mode: 0644, Size: int64(len(seed))}); err != nil {
		return err
	}
	if _, err = t.Write(seed); err != nil {
		return err
	}
	if err = t.Close(); err != nil {
		return err
	}
	if _, err = d.run(ctx, &buf, "cp", "-", id+":/docker-entrypoint-initdb.d/"); err != nil {
		return errors.New("Не удалось передать учебные данные контейнеру.")
	}
	return nil
}

func (d dockerCLI) start(ctx context.Context, r resource, fresh bool) error {
	c, _, err := d.inspect(ctx, r)
	if err != nil {
		return err
	}
	if c.ID == "" {
		return errOwner
	}
	if !c.State.Running {
		if _, err = d.run(ctx, nil, "start", c.ID); err != nil {
			return err
		}
	}
	wait, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()
	for {
		if _, err = d.run(wait, nil, "exec", "--user", "postgres", c.ID, "pg_isready", "-q", "-h", "127.0.0.1", "-d", "sql_learn", "-U", "sql_student"); err == nil {
			break
		}
		info, _, inspectErr := d.inspect(wait, r)
		if inspectErr != nil {
			return inspectErr
		}
		if !info.State.Running {
			return errors.New("PostgreSQL остановился во время запуска. Проверь журнал контейнера в Docker.")
		}
		select {
		case <-time.After(400 * time.Millisecond):
		case <-wait.Done():
			return errors.New("PostgreSQL не успел запуститься. Обнови статус.")
		}
	}
	if fresh {
		query := `SELECT current_user='sql_student' AND current_database()='sql_learn'
		  AND current_setting('server_version_num')::int / 10000=18
		  AND NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
		  AND has_schema_privilege('sandbox','CREATE') AND NOT has_schema_privilege('academy','CREATE')
		  AND (SELECT count(*) FROM academy.products)=18
		  AND (SELECT count(*) FROM academy.orders)=31
		  AND (SELECT count(*) FROM information_schema.tables WHERE table_schema='academy')=17`
		check, err := d.run(wait, nil, "exec", "--user", "postgres", "-e", "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=10s",
			c.ID, "psql", "-XqAt", "-U", "sql_student", "-d", "sql_learn", "-c", query)
		if err != nil || check != "t" {
			return errors.New("Проверь версию PostgreSQL, состав таблиц и права ролей в новой базе. По крайней мере одно из требований не выполнено.")
		}
	}
	return nil
}

func (d dockerCLI) stop(ctx context.Context, r resource, discard bool) error {
	c, volume, err := d.inspect(ctx, r)
	if err != nil {
		return err
	}
	if c.State.Running {
		if _, err = d.run(ctx, nil, "stop", "--timeout", "30", c.ID); err != nil {
			return err
		}
	}
	if !discard {
		return nil
	}
	if c.ID != "" {
		if _, err = d.run(ctx, nil, "rm", c.ID); err != nil {
			return err
		}
	}
	if volume {
		rest, owned, err := d.inspect(ctx, r)
		if err != nil {
			return err
		}
		if rest.ID != "" || !owned {
			return errOwner
		}
		if _, err = d.run(ctx, nil, "volume", "rm", r.volume()); err != nil {
			return err
		}
	}
	return nil
}
