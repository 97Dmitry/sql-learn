package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/jackc/pgx/v5/pgproto3"
)

func TestDockerIsolation(t *testing.T) {
	for _, host := range []string{"tcp://127.0.0.1:2375", "ssh://host", "npipe:////server/pipe/docker_engine", "http://localhost", ""} {
		if localEngine(host) {
			t.Fatal("unexpected endpoint", host)
		}
	}
	for _, host := range []string{"unix:///var/run/docker.sock", "npipe:////./pipe/dockerDesktopLinuxEngine"} {
		if !localEngine(host) {
			t.Fatal("supported endpoint rejected")
		}
	}
	r := labResource{ID: randomToken(), Proof: randomToken(), Image: "sha256:" + strings.Repeat("0", 64), Container: strings.Repeat("1", 64)}
	v := volumeInfo{Name: r.volume(), Driver: "local", Scope: "local", Labels: map[string]string{labLabel: r.Proof}}
	if !v.owned(r) {
		t.Fatal("valid lab volume")
	}
	v.Options = map[string]string{"type": "none"}
	if v.owned(r) {
		t.Fatal("bind-backed volume accepted")
	}
	v.Options = nil
	v.Labels[labLabel] = "foreign"
	if v.owned(r) {
		t.Fatal("foreign volume accepted")
	}
	c := containerInfo{ID: r.Container, Name: "/" + r.name(), Image: r.Image}
	c.Config.Labels = map[string]string{labLabel: r.Proof}
	c.HostConfig.NetworkMode = "none"
	if err := json.Unmarshal([]byte(`[{"Type":"volume","Driver":"local","Destination":"/var/lib/postgresql","Name":"`+r.volume()+`","RW":true}]`), &c.Mounts); err != nil {
		t.Fatal(err)
	}
	if !c.owned(r) {
		t.Fatal("valid lab container")
	}
	for _, change := range []func(*containerInfo){
		func(c *containerInfo) { c.ID = strings.Repeat("2", 64) },
		func(c *containerInfo) { c.Image = "wrong" },
		func(c *containerInfo) { c.HostConfig.Privileged = true },
		func(c *containerInfo) { c.HostConfig.NetworkMode = "bridge" },
		func(c *containerInfo) { c.HostConfig.Binds = []string{"/tmp"} },
		func(c *containerInfo) { c.Mounts = nil },
		func(c *containerInfo) { c.Config.Labels = nil },
	} {
		other := c
		change(&other)
		if other.owned(r) {
			t.Fatal("unverified container accepted")
		}
	}
	l := newLaboratory(t.TempDir(), fstest.MapFS{})
	if err := l.save(labJournal{Engine: "x", Current: &r, Pending: &r}); err != nil {
		t.Fatal(err)
	}
	if _, err := l.journal(); !errors.Is(err, errOwner) {
		t.Fatal("overlapping generations accepted")
	}
	query := labQuery{Generation: r.ID, SQL: "SELECT 1", Slot: "admin"}
	if query.valid() {
		t.Fatal("admin without explicit consent")
	}
	query.Admin = true
	if !query.valid() {
		t.Fatal("admin confirmation rejected")
	}
	query.Slot = "A"
	if query.valid() {
		t.Fatal("admin flag accepted for student session")
	}
	query.Admin = false
	query.SQL = "SELECT 1\x00"
	if query.valid() {
		t.Fatal("protocol terminator accepted")
	}
}

func TestLabWireResults(t *testing.T) {
	var source, submitted bytes.Buffer
	write := func(m pgproto3.BackendMessage) {
		data, err := m.Encode(nil)
		if err != nil {
			t.Fatal(err)
		}
		source.Write(data)
	}
	write(&pgproto3.RowDescription{Fields: []pgproto3.FieldDescription{{Name: []byte("n"), DataTypeOID: 1700}, {Name: []byte("s"), DataTypeOID: 25}}})
	for range 502 {
		write(&pgproto3.DataRow{Values: [][]byte{[]byte("987654321098765432.00"), nil}})
	}
	write(&pgproto3.CommandComplete{CommandTag: []byte("SELECT 502")})
	write(&pgproto3.NoticeResponse{Message: "проверка"})
	write(&pgproto3.ErrorResponse{Code: "22012", Message: "division by zero", Position: 5})
	write(&pgproto3.ReadyForQuery{TxStatus: 'E'})
	session := &labSession{client: pgproto3.NewFrontend(&source, &submitted)}
	result, err := session.run("SELECT 1")
	if err != nil || result.Transaction != "E" || result.Error["code"] != "22012" || len(result.Notices) != 1 || len(result.Grids) != 1 {
		t.Fatal(err)
	}
	g := result.Grids[0]
	if len(g.Rows) != 500 || !g.Clipped || g.Count != 502 || g.Rows[0][0] != "987654321098765432.00" || g.Rows[0][1] != nil {
		t.Fatal("truncation, precision or NULL regression")
	}
}

// Never take the path from a caller. The test owns only its new profile
// and resources identified by the journal in that directory.
func testLabFolder(t *testing.T) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "lab")
	t.Cleanup(func() {
		l := newLaboratory(dir, nil)
		s, err := l.journal()
		if err != nil {
			t.Error(err)
			return
		}
		if s.Current == nil && s.Pending == nil {
			return
		}
		clean, done := context.WithTimeout(context.Background(), 90*time.Second)
		defer done()
		d, _, err := s.docker(clean)
		if err != nil {
			t.Error(err)
			return
		}
		for _, r := range []*labResource{s.Current, s.Pending} {
			if r != nil {
				if err := d.stop(clean, *r, true); err != nil {
					t.Error(err)
				}
			}
		}
	})
	return dir
}

func TestDockerBrowser(t *testing.T) {
	if os.Getenv("SQLLEARN_TEST_DOCKER_UI") != "1" {
		t.Skip("optional browser test with local Docker")
	}
	cmd := exec.Command("node", "tests/lab.mjs", testLabFolder(t))
	cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		t.Fatal(err)
	}
}

// Only student SELECTs besides the image's standard bootstrap; compare
// the cluster identifier across restarts.
func TestDockerLab(t *testing.T) {
	if os.Getenv("SQLLEARN_TEST_DOCKER") != "1" {
		t.Skip("optional isolated Docker integration")
	}
	assets, _ := fs.Sub(web, "web/dist")
	dir := testLabFolder(t)
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	l := newLaboratory(dir, assets)
	t.Cleanup(func() { l.closeAll() })
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Minute)
	defer cancel()
	manage := func(action string, cmd labCommand) labStatus {
		t.Helper()
		info, err := l.manage(ctx, action, cmd)
		if err != nil {
			t.Fatalf("%s: %v", action, err)
		}
		return info
	}
	clusterID := func() string {
		t.Helper()
		s, _ := l.journal()
		d, _, err := s.docker(ctx)
		if err != nil {
			t.Fatal(err)
		}
		info, _, err := d.inspect(ctx, *s.Current)
		if err != nil {
			t.Fatal(err)
		}
		text, err := d.run(ctx, nil, "exec", "--user", "postgres", "-e", "LC_ALL=C", info.ID, "pg_controldata")
		if err != nil {
			t.Fatal(err)
		}
		for _, line := range strings.Split(text, "\n") {
			if strings.HasPrefix(line, "Database system identifier:") {
				return strings.TrimSpace(strings.TrimPrefix(line, "Database system identifier:"))
			}
		}
		t.Fatal("missing system identifier")
		return ""
	}
	if manage("status", labCommand{}).State != "empty" {
		t.Fatal("non-empty test profile")
	}
	initial := manage("start", labCommand{})
	if initial.State != "running" || initial.Pending != "" {
		t.Fatal("startup incomplete")
	}
	before := clusterID()
	query := func(slot, ticket, sql string) labAnswer {
		t.Helper()
		a, err := l.execute(ctx, labQuery{Generation: initial.Generation, Slot: slot, Session: ticket, SQL: sql})
		if err != nil {
			t.Fatal(err)
		}
		return a
	}
	pids := map[uint32]bool{}
	var session string
	for _, slot := range []string{"A", "B", "observer"} {
		a := query(slot, "", `SELECT current_user, current_setting('application_name'), count(*) FROM academy.products`)
		if a.Error != nil || pids[a.PID] || a.PID == 0 || len(a.Grids) != 1 || a.Transaction != "I" {
			t.Fatal("session identity", a.Error)
		}
		row := a.Grids[0].Rows[0]
		if row[0] != "sql_student" || row[1] != "course-"+slot || row[2] != "18" {
			t.Fatal("role, app name or seed mismatch")
		}
		pids[a.PID] = true
		again := query(slot, a.Session, "SELECT 'тест' AS x, 1.200::numeric AS x, NULL; SELECT 1")
		if again.PID != a.PID || len(again.Grids) != 2 || again.Grids[0].Rows[0][1] != "1.200" || again.Grids[0].Rows[0][2] != nil {
			t.Fatal("lost connection or corrupted result")
		}
		if slot == "A" {
			session = a.Session
		}
	}
	bad := query("A", session, "SELECT 1/0")
	if bad.Error["code"] != "22012" || query("A", session, "SELECT 1").PID != bad.PID {
		t.Fatal("SQLSTATE or implicit reconnect")
	}
	if _, err := l.execute(ctx, labQuery{Generation: initial.Generation, Slot: "B", Session: session, SQL: "SELECT 1"}); err == nil {
		t.Fatal("wrong slot accepted")
	}
	if _, err := l.manage(ctx, "reset", labCommand{Generation: initial.Generation, Confirm: "other"}); err == nil {
		t.Fatal("invalid reset proof accepted")
	}
	stop := manage("stop", labCommand{initial.Generation, initial.Name})
	if stop.State != "stopped" || stop.Volume != initial.Volume {
		t.Fatal("volume detached")
	}
	l = newLaboratory(dir, assets)
	restart := manage("start", labCommand{Generation: initial.Generation})
	if restart.Volume != initial.Volume || clusterID() != before {
		t.Fatal("cluster lost on restart")
	}
	l.assets = fstest.MapFS{}
	if _, err := l.manage(ctx, "reset", labCommand{initial.Generation, initial.Volume}); err == nil || clusterID() != before {
		t.Fatal("failed preparation damaged old cluster")
	}
	l.assets = assets
	fresh := manage("reset", labCommand{initial.Generation, initial.Volume})
	if fresh.Generation == initial.Generation || fresh.Volume == initial.Volume || fresh.State != "running" || fresh.Pending != "" || clusterID() == before {
		t.Fatal("reset incomplete")
	}
	if _, err := l.manage(ctx, "stop", labCommand{initial.Generation, initial.Name}); err == nil {
		t.Fatal("stale action accepted")
	}
}
