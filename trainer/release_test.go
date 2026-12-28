package main

import (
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
	"strings"
	"testing"
	"testing/fstest"
	"time"
)

func checkPracticeContext(t *testing.T, bundle []byte) {
	t.Helper()
	c, err := loadCatalog(fstest.MapFS{"bundle/course.json": {Data: bundle}})
	if err != nil {
		t.Fatal(err)
	}
	// These numbers belong to the independent input in 15.08, not to academy.
	// The generator contract is referenced from multiple later modules.
	for id, required := range map[string][]string{
		"08.01.01.01": {"CREATE TABLE sandbox.arrivals"},
		"08.07.01.01": {"`account_id` | `integer`"},
		"14.06.01.09": {"`account_id` | `integer`"},
		"15.08.01.07": {"22 901 partially_refunded", "`account_id` | `integer`"},
	} {
		s := submission{ID: id, Answers: map[string]string{id: "-- проверка контекста"}}
		payload, _, _, err := s.prepare(c)
		if err != nil {
			t.Fatalf("prepare %s: %v", id, err)
		}
		for _, fragment := range required {
			if bytes.Count(payload, []byte(fragment)) != 1 {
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
	binary, err := filepath.Abs(binary)
	if err != nil {
		t.Fatal(err)
	}
	tmp := t.TempDir()
	data := filepath.Join(tmp, "Учебный профиль")
	token := ""
	for attempt := range 2 {
		func() {
			ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
			defer cancel()
			cmd := exec.CommandContext(ctx, binary, "-no-browser", "-data", data,
				"-codex", filepath.Join(tmp, "missing"))
			cmd.Dir = tmp
			stdout, err := cmd.StdoutPipe()
			if err != nil {
				t.Fatal(err)
			}
			if err = cmd.Start(); err != nil {
				t.Fatal(err)
			}
			defer func() {
				if cmd.ProcessState == nil {
					cancel()
					_ = cmd.Wait()
				}
			}()
			url := regexp.MustCompile(`^(http://127\.0\.0\.1:\d+)/#key=([0-9a-f]{64})$`)
			scanner := bufio.NewScanner(stdout)
			var session []string
			for scanner.Scan() {
				session = url.FindStringSubmatch(scanner.Text())
				if session != nil {
					break
				}
			}
			if session == nil || session[2] == token {
				t.Fatal("a fresh private launch URL was not issued")
			}
			token = session[2]
			call := func(path, body, auth string, code int) []byte {
				t.Helper()
				method := "GET"
				if body != "" {
					method = "POST"
				}
				req, err := http.NewRequestWithContext(ctx, method, session[1]+path, strings.NewReader(body))
				if err != nil {
					t.Fatal(err)
				}
				req.Header.Set("Content-Type", "application/json")
				if auth != "" {
					req.Header.Set("Authorization", "Bearer "+auth)
				}
				res, err := http.DefaultClient.Do(req)
				if err != nil {
					t.Fatal(err)
				}
				defer res.Body.Close()
				b, err := io.ReadAll(res.Body)
				if err != nil || res.StatusCode != code || len(b) == 0 {
					t.Fatalf("%s: HTTP %d, %d bytes, %v", path, res.StatusCode, len(b), err)
				}
				return b
			}
			call("/api/state", "", "", 401)
			var s snapshot
			if json.Unmarshal(call("/api/state", "", token, 200), &s) != nil || s.Revision != uint64(attempt) {
				t.Fatal("unexpected profile revision")
			}
			const id = "01.01.01.01"
			if attempt == 0 {
				js := regexp.MustCompile(`src="(/assets/index-[\w-]+\.js)"`).FindSubmatch(call("/", "", "", 200))
				if js == nil {
					t.Fatal("missing bundled script")
				}
				call(string(js[1]), "", "", 200)
				call("/third-party.txt", "", "", 200)
				call("/bundle/init.sql", "", "", 200)
				if !bytes.HasPrefix(call("/bundle/sql-learn-lab.zip", "", "", 200), []byte("PK")) {
					t.Fatal("missing standalone laboratory")
				}
				bundle := call("/bundle/course.json", "", "", 200)
				if !bytes.Contains(bundle, []byte("15.08.01.13")) {
					t.Fatal("missing final assignment")
				}
				checkPracticeContext(t, bundle)
				if !bytes.Contains(call("/api/codex", "", token, 200), []byte(`"missing"`)) {
					t.Fatal("unexpected Codex client")
				}
				call("/api/save", `{"revision":0,"current":"01.01.01.01","tasks":{"01.01.01.01":{"code":"-- черновик","history":[]}}}`, token, 200)
			} else if s.Profile.Current != id || s.Profile.Tasks[id].Code != "-- черновик" {
				t.Fatal("lost draft on restart")
			}
			call("/api/shutdown", "{}", token, 200)
			if err := cmd.Wait(); err != nil {
				t.Fatal(err)
			}
		}()
	}
}
