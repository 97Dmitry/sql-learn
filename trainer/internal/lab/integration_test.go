package lab

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

// Never take the path from a caller. The test owns only its new profile
// and resources identified by the journal in that directory.
func testLabFolder(t *testing.T) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "lab")
	t.Cleanup(func() {
		l := New(dir, nil)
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
		for _, r := range []*resource{s.Current, s.Pending} {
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
	cmd.Dir = "../.."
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
	assets := os.DirFS("../../cmd/sql-learn/web/dist")
	dir := testLabFolder(t)
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	l := New(dir, assets)
	t.Cleanup(func() { l.CloseSessions() })
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Minute)
	defer cancel()
	manage := func(action string, cmd Command) Status {
		t.Helper()
		info, err := l.Manage(ctx, action, cmd)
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
	if manage("status", Command{}).State != "empty" {
		t.Fatal("non-empty test profile")
	}
	initial := manage("start", Command{})
	if initial.State != "running" || initial.Pending != "" {
		t.Fatal("startup incomplete")
	}
	before := clusterID()
	query := func(slot, ticket, sql string) Answer {
		t.Helper()
		a, err := l.Execute(ctx, Query{Generation: initial.Generation, Slot: slot, Session: ticket, SQL: sql})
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
	if _, err := l.Execute(ctx, Query{Generation: initial.Generation, Slot: "B", Session: session, SQL: "SELECT 1"}); err == nil {
		t.Fatal("wrong slot accepted")
	}
	if _, err := l.Manage(ctx, "reset", Command{Generation: initial.Generation, Confirm: "other"}); err == nil {
		t.Fatal("invalid reset proof accepted")
	}
	stop := manage("stop", Command{initial.Generation, initial.Name})
	if stop.State != "stopped" || stop.Volume != initial.Volume {
		t.Fatal("volume detached")
	}
	l = New(dir, assets)
	restart := manage("start", Command{Generation: initial.Generation})
	if restart.Volume != initial.Volume || clusterID() != before {
		t.Fatal("cluster lost on restart")
	}
	l.assets = fstest.MapFS{}
	if _, err := l.Manage(ctx, "reset", Command{initial.Generation, initial.Volume}); err == nil || clusterID() != before {
		t.Fatal("failed preparation damaged old cluster")
	}
	l.assets = assets
	fresh := manage("reset", Command{initial.Generation, initial.Volume})
	if fresh.Generation == initial.Generation || fresh.Volume == initial.Volume || fresh.State != "running" || fresh.Pending != "" || clusterID() == before {
		t.Fatal("reset incomplete")
	}
	if _, err := l.Manage(ctx, "stop", Command{initial.Generation, initial.Name}); err == nil {
		t.Fatal("stale action accepted")
	}
}
