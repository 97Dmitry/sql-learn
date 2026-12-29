package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"sqllearn/trainer/internal/course"
)

func loadCatalog(t *testing.T, bundle []byte) *course.Catalog {
	t.Helper()
	c, err := course.Load(fstest.MapFS{"bundle/course.json": {Data: bundle}})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// A valid old profile can refer to any chapter, practice and personal
// lesson source, even when the small upgrade fixture below does not.
func checkProfileReferences(t *testing.T, old []byte, format int, current *course.Catalog) {
	t.Helper()
	sources := current.Sources()
	for _, source := range loadCatalog(t, old).Sources() {
		if !slices.Contains(sources, source) {
			t.Errorf("lost source for personal lessons: %s", source)
		}
	}
	var prior struct {
		Docs    map[string]json.RawMessage
		Modules []struct {
			Lessons []struct{ Practices []course.Practice }
		}
	}
	if err := json.Unmarshal(old, &prior); err != nil {
		t.Fatal(err)
	}
	for path := range prior.Docs {
		if format == 1 && strings.HasPrefix(path, "course/module-01/") {
			continue
		}
		if !current.HasDocument(path) {
			t.Errorf("lost reading mark target: %s", path)
		}
	}
	for _, module := range prior.Modules {
		for _, lesson := range module.Lessons {
			for _, p := range lesson.Practices {
				if format == 1 && strings.HasPrefix(p.ID, "01.") {
					continue
				}
				next, ok := current.Practice(p.ID)
				if !ok || !slices.EqualFunc(p.Tasks, next.Tasks, func(a, b course.Task) bool { return a.ID == b.ID }) {
					t.Errorf("reviewed task IDs changed without a migration: %s", p.ID)
				}
			}
		}
	}
}

func checkPracticeContext(t *testing.T, c *course.Catalog) {
	t.Helper()
	research, ok := c.ForTask("01.07.01.16")
	if !ok || !strings.Contains(research.Intro, "Что будет проверяться") {
		t.Fatal("missing practice criteria in 01.07")
	}
	for _, task := range research.Tasks {
		instruction := research.BlockIntros[task.Block]
		required := task.Number >= 15 && task.Number <= 17
		if strings.Contains(instruction, "ссылка на конкретный раздел документации") != required {
			t.Errorf("wrong documentation requirement for %s", task.ID)
		}
	}
	// Open a later exercise directly: its inputs must be in its own block or
	// the practice context, even when earlier exercise text is not displayed.
	for id, input := range map[string]string{
		"03.02.01.09": "(5,A),(6,A),(7,NULL),(8,C)",
		"06.03.01.06": "1→2,1→3,1→4,2→5,3→6,5→7,6→8",
		"06.04.01.02": "1→2,1→3,2→4,3→4,4→1",
		"06.04.01.06": "1→2,1→3,1→4,2→5,3→6,5→7,6→8",
		"07.03.01.08": "(9,10,3),(10,10,NULL),(11,14,2),(12,15,5),(13,16,9)",
	} {
		p, ok := c.ForTask(id)
		if !ok {
			t.Fatalf("no practice for %s", id)
		}
		for _, task := range p.Tasks {
			if task.ID == id && strings.Count(p.Intro+"\n"+p.BlockIntros[task.Block], input) != 1 {
				t.Errorf("missing or duplicated input for %s", id)
			}
		}
	}
	// These numbers belong to the independent input in 15.08, not to academy.
	// The generator contract is referenced from multiple later modules.
	for id, required := range map[string][]string{
		"08.01.01.01": {"CREATE TABLE sandbox.arrivals"},
		"08.07.01.01": {"`account_id` | `integer`"},
		"14.06.01.09": {"`account_id` | `integer`"},
		"15.08.01.07": {
			"22 901 partially_refunded", "`account_id` | `integer`",
			"2024-03-31 20:00-04", "## Границы повтора",
		},
	} {
		practice, ok := c.ForTask(id)
		if !ok {
			t.Fatalf("no practice for %s", id)
		}
		notes := strings.Join(practice.Notes, "\n")
		for _, fragment := range required {
			if strings.Count(notes, fragment) != 1 {
				t.Errorf("missing or duplicated lesson input in %s: %s", id, fragment)
			}
		}
	}
}

// Run against the actual release, from an empty directory, on its target OS.
// This test never uses the installed Codex client or the user's data directory.
func TestPackagedExecutable(t *testing.T) {
	binary := os.Getenv("SQLLEARN_TEST_BINARY")
	if binary == "" {
		t.Skip("optional release smoke test")
	}
	// Optionally let the last published build create the profile. Run the
	// candidate twice: a successful read alone doesn't prove it can save it.
	first := os.Getenv("SQLLEARN_PREVIOUS_BINARY")
	if first == "" {
		first = binary
	}
	tmp := t.TempDir()
	const task = "01.01.01.01"

	original := launch(t, first, tmp)
	format := original.state(t, 0, "").Format
	if format != 1 && format != 2 {
		t.Fatalf("unexpected source format %d", format)
	}
	var oldBundle []byte
	if first != binary {
		oldBundle = original.call(t, "/bundle/course.json", "", 200)
	}
	original.call(t, "/api/save", `{
		"revision":0, "current":"15.08.01.02",
		"settings":{"theme":"dark","fontSize":17,"wrap":true,"suggest":true,"indent":2,"completionCounts":{"keyword:select":2}},
		"tasks":{
			"01.01.01.01":{"code":"-- черновик","history":[]},
			"15.08.01.02":{"code":"-- проект","star":true,"updated":2,
				"history":[{"code":"-- первая запись","kind":"save","at":1}]}
		}
	}`, 200)
	original.stop(t)
	legacy := filepath.Join(tmp, "Учебный профиль", "profile.json")
	var backup []byte
	if format == 1 {
		var err error
		if backup, err = os.ReadFile(legacy); err != nil {
			t.Fatal(err)
		}
	}

	upgraded := launch(t, binary, tmp)
	before := upgraded.state(t, 1, original.token)
	catalog := upgraded.checkAssets(t)
	if oldBundle != nil {
		checkProfileReferences(t, oldBundle, format, catalog)
	}
	before.checkProject(t)
	draft, present := before.Tasks[task]
	if before.Format != 2 || (format == 1 && present) || (format == 2 && draft.Code != "-- черновик") {
		t.Fatal("draft was lost or attached to a different exercise")
	}
	if before.Settings.Theme != "dark" || before.Settings.Indent != 2 || before.Settings.CompletionCounts["keyword:select"] != 2 {
		t.Fatal("changed preferences or completion history on upgrade")
	}
	upgraded.call(t, "/api/save", `{"revision":0,"current":"warmup"}`, 409)
	upgraded.call(t, "/api/save", `{
		"revision":1,
		"settings":{"theme":"dark","fontSize":17,"wrap":true,"suggest":true,"indent":2,"completionCounts":{"keyword:select":3}},
		"tasks":{"01.01.01.01":{"code":"-- вторая версия","star":true,"history":[]}}
	}`, 200)
	upgraded.stop(t)

	restarted := launch(t, binary, tmp)
	after := restarted.state(t, 2, upgraded.token)
	after.checkProject(t)
	if after.Format != 2 || after.Tasks[task].Code != "-- вторая версия" || !after.Tasks[task].Star {
		t.Fatal("lost changes on restart")
	}
	if after.Settings.Theme != "dark" || after.Settings.Indent != 2 || after.Settings.CompletionCounts["keyword:select"] != 3 {
		t.Fatal("lost editor preferences or completion counts on restart")
	}
	restarted.stop(t)
	if format == 1 {
		if data, err := os.ReadFile(legacy); err != nil || !bytes.Equal(backup, data) {
			t.Fatal("legacy profile was modified", err)
		}
	}
}

// Decode the public JSON independently of the Go types that produced it.
// A simultaneous tag rename in the writer and reader must break this test.
type publicProfile struct {
	Format   int    `json:"format"`
	Current  string `json:"current"`
	Settings struct {
		Theme            string         `json:"theme"`
		Indent           int            `json:"indent"`
		CompletionCounts map[string]int `json:"completionCounts"`
	} `json:"settings"`
	Tasks map[string]struct {
		Code    string `json:"code"`
		Star    bool   `json:"star"`
		History []struct {
			Code string `json:"code"`
			Kind string `json:"kind"`
			At   int64  `json:"at"`
		} `json:"history"`
	} `json:"tasks"`
}

func (p publicProfile) checkProject(t *testing.T) {
	t.Helper()
	const id = "15.08.01.02"
	project := p.Tasks[id]
	if p.Current != id || project.Code != "-- проект" || !project.Star {
		t.Fatal("lost project selection, draft or bookmark")
	}
	if len(project.History) != 1 {
		t.Fatalf("expected one saved project version, got %d", len(project.History))
	}
	v := project.History[0]
	if v.Kind != "save" || v.At != 1 || v.Code != "-- первая запись" {
		t.Fatal("changed saved project version")
	}
}

type runningApp struct {
	cmd   *exec.Cmd
	ctx   context.Context
	url   string
	token string
}

func launch(t *testing.T, path, dir string) *runningApp {
	t.Helper()
	binary, err := filepath.Abs(path)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), 25*time.Second)
	t.Cleanup(cancel)
	cmd := exec.CommandContext(ctx, binary, "-no-browser", "-data", filepath.Join(dir, "Учебный профиль"),
		"-codex", filepath.Join(dir, "missing"))
	cmd.Dir = dir
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if cmd.ProcessState == nil {
			cancel()
			_ = cmd.Wait()
		}
	})
	pattern := regexp.MustCompile(`^(http://127\.0\.0\.1:\d+)/#key=([0-9a-f]{64})$`)
	lines := bufio.NewScanner(stdout)
	for lines.Scan() {
		if match := pattern.FindStringSubmatch(lines.Text()); match != nil {
			return &runningApp{cmd: cmd, ctx: ctx, url: match[1], token: match[2]}
		}
	}
	t.Fatal("missing private launch URL")
	return nil
}

func (a *runningApp) stop(t *testing.T) {
	t.Helper()
	a.call(t, "/api/shutdown", "{}", 200)
	if err := a.cmd.Wait(); err != nil {
		t.Fatal(err)
	}
}

func (a *runningApp) call(t *testing.T, path, body string, want int) []byte {
	t.Helper()
	method := "GET"
	if body != "" {
		method = "POST"
	}
	req, err := http.NewRequestWithContext(a.ctx, method, a.url+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if strings.HasPrefix(path, "/api/") && a.token != "" {
		req.Header.Set("Authorization", "Bearer "+a.token)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	b, err := io.ReadAll(res.Body)
	if err != nil || res.StatusCode != want || len(b) == 0 {
		t.Fatalf("%s: HTTP %d, want %d, %d bytes, %v", path, res.StatusCode, want, len(b), err)
	}
	return b
}

func (a *runningApp) state(t *testing.T, revision uint64, previous string) publicProfile {
	t.Helper()
	if a.token == previous {
		t.Fatal("launch token reused")
	}
	outsider := runningApp{url: a.url, ctx: a.ctx, token: previous}
	outsider.call(t, "/api/state", "", 401)
	var s struct {
		Revision uint64        `json:"revision"`
		Profile  publicProfile `json:"profile"`
	}
	if err := json.Unmarshal(a.call(t, "/api/state", "", 200), &s); err != nil || s.Revision != revision {
		t.Fatalf("expected revision %d, got format %d and revision %d: %v", revision, s.Profile.Format, s.Revision, err)
	}
	return s.Profile
}

func checkLabArchive(t *testing.T, body []byte) {
	t.Helper()
	// Keep this list independent of the packager. Administrative scripts
	// and the verification stack must stay out of the student download.
	want := map[string]bool{
		"README.md":                        true,
		"infra/lab.compose.yml":            true,
		"scripts/lab-session.sh":           true,
		"scripts/check-lab-data.sql":       true,
		"db/init/00-roles.sql":             true,
		"db/init/01-schema.sql":            true,
		"db/init/02-seed.sql":              true,
		"db/init/03-schema-enrichment.sql": true,
		"db/init/04-seed-enrichment.sql":   true,
		"db/init/05-privileges.sql":        true,
		"db/init/06-seed-coverage.sql":     true,
	}
	archive, err := zip.NewReader(bytes.NewReader(body), int64(len(body)))
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range archive.File {
		if !want[file.Name] || !file.Mode().IsRegular() {
			t.Fatalf("unexpected or duplicate lab file: %q", file.Name)
		}
		delete(want, file.Name)
		r, err := file.Open()
		if err != nil {
			t.Fatal(err)
		}
		content, err := io.ReadAll(r)
		r.Close()
		if err != nil || len(content) == 0 {
			t.Fatalf("invalid lab file %q: %v", file.Name, err)
		}
		if file.Name == "README.md" && bytes.Contains(content, []byte("](infrastructure.md")) {
			t.Fatal("standalone guide links to an absent infrastructure manual")
		}
	}
	if len(want) > 0 {
		t.Fatalf("missing lab files: %v", want)
	}
}

func (a *runningApp) checkAssets(t *testing.T) *course.Catalog {
	t.Helper()
	js := regexp.MustCompile(`src="(/assets/index-[\w-]+\.js)"`).FindSubmatch(a.call(t, "/", "", 200))
	if js == nil {
		t.Fatal("missing bundled script")
	}
	a.call(t, string(js[1]), "", 200)
	a.call(t, "/third-party.txt", "", 200)
	a.call(t, "/bundle/init.sql", "", 200)
	checkLabArchive(t, a.call(t, "/bundle/sql-learn-lab.zip", "", 200))
	bundle := a.call(t, "/bundle/course.json", "", 200)
	if !bytes.Contains(bundle, []byte("15.08.01.13")) {
		t.Fatal("missing final assignment")
	}
	c := loadCatalog(t, bundle)
	checkPracticeContext(t, c)
	if !bytes.Contains(a.call(t, "/api/codex", "", 200), []byte(`"missing"`)) {
		t.Fatal("unexpected Codex client")
	}
	return c
}
