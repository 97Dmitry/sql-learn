package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
)

func testCatalog(t *testing.T) *catalog {
	t.Helper()
	raw := `{"docs":{"lesson.md":"Раздел"},"tables":[{"name":"products"}],"modules":[{"lessons":[
		{"title":"Тест","practices":[{"id":"01.01.01","intro":"Условия","tasks":[
		{"id":"01.01.01.01","text":"Проверка вывода"},{"id":"01.01.01.02","text":"Вторая задача"}]}]}]}]}`
	c, err := loadCatalog(fstest.MapFS{"bundle/course.json": {Data: []byte(raw)}})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func TestProfilePersistence(t *testing.T) {
	dir, c := t.TempDir(), testCatalog(t)
	db, err := openStore(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	if second, err := openStore(dir, c); err == nil {
		second.lock.Close()
		t.Fatal("concurrent profile lock accepted")
	}
	old := db.read()
	data := patch{Current: "01.01.01.01", Read: map[string]bool{"lesson.md": true},
		Tasks: map[string]*work{"01.01.01.01": {Code: "-- ответ по-русски", History: []version{{Kind: "save", Code: "SELECT 1"}}}}}
	if rev, err := db.save(data); err != nil || rev != 1 {
		t.Fatal(rev, err)
	}
	if len(old.Profile.Tasks) != 0 || len(old.Profile.Read) != 0 {
		t.Fatal("read snapshot was mutated")
	}
	if _, err := db.save(data); !errors.Is(err, errConflict) {
		t.Fatal("stale update accepted", err)
	}
	if _, err := db.save(patch{Revision: 1, Current: "../wrong"}); !errors.Is(err, errInvalid) {
		t.Fatal("invalid task accepted")
	}
	db.lock.Close()
	db, err = openStore(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	got := db.read()
	if got.Revision != 1 || got.Profile.Tasks[got.Profile.Current].Code != "-- ответ по-русски" ||
		!got.Profile.Read["lesson.md"] || got.Profile.Tasks[got.Profile.Current].History[0].Code != "SELECT 1" {
		t.Fatal(got)
	}
	if _, err := db.save(patch{Revision: 1, Tasks: map[string]*work{got.Profile.Current: nil}}); err != nil || len(db.read().Profile.Tasks) != 0 {
		t.Fatal("could not reset a task", err)
	}
	clean := fresh()
	if _, err := db.save(patch{Revision: 2, Replace: &clean}); err != nil || len(db.read().Profile.Read) != 0 {
		t.Fatal("could not reset profile", err)
	}
	db.lock.Close()
}

func TestCorruptProfileNeverOverwritten(t *testing.T) {
	dir := t.TempDir()
	file := filepath.Join(dir, "profile.json")
	raw := []byte(`{"profile":{"current":"warmup"}} stale`)
	if err := os.WriteFile(file, raw, 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := openStore(dir, testCatalog(t)); !errors.Is(err, errInvalid) {
		t.Fatal("invalid file was accepted", err)
	}
	if got, err := os.ReadFile(file); err != nil || !bytes.Equal(raw, got) {
		t.Fatal(err, "file changed")
	}
}

func TestLocalAPI(t *testing.T) {
	db, err := openStore(t.TempDir(), testCatalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.lock.Close()
	s := server{store: db, token: "token", host: "127.0.0.1:4567", reviewer: &reviewer{}}
	h := s.handler(fstest.MapFS{"index.html": {Data: []byte("OK")}})
	for _, tc := range []struct {
		method, path, key, origin, body string
		want                            int
	}{
		{"GET", "/", "", "", "", 200},
		{"GET", "/api/state", "", "", "", 401},
		{"GET", "/api/state", "token", "https://example.org", "", 403},
		{"GET", "/api/state", "token", "", "", 200},
		{"POST", "/api/save", "token", "", "", 415},
		{"POST", "/api/save", "token", "", `{"revision":0,"foo":false}`, 400},
		{"POST", "/api/save", "token", "", `{"revision":0,"current":"01.01.01.02"}`, 200},
		{"POST", "/api/save", "token", "", `{"revision":0,"current":"warmup"}`, 409},
		{"GET", "/api/codex", "token", "", "", 200},
		{"POST", "/api/review", "token", "", `{"revision":0,"id":"01.01.01.01","answers":{"01.01.01.01":"SELECT 1"}}`, 409},
		{"POST", "/api/lesson", "token", "", `{"revision":0,"kind":"retake","from":"P01.01","attemptAt":100,"share":true}`, 409},
		{"POST", "/api/review", "token", "", `{"revision":1,"id":"01.01.01","answers":{}}`, 400},
		{"POST", "/api/review", "token", "", `{"revision":1,"id":"01.01.01.01","answers":{"01.01.01.01":"SELECT 1"}}`, 503},
	} {
		req := httptest.NewRequest(tc.method, "http://"+s.host+tc.path, strings.NewReader(tc.body))
		req.Header.Set("Origin", tc.origin)
		req.Header.Set("Authorization", "Bearer "+tc.key)
		if tc.body != "" {
			req.Header.Set("Content-Type", "application/json")
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code != tc.want || w.Header().Get("Content-Security-Policy") == "" || w.Header().Get("Access-Control-Allow-Origin") != "" {
			t.Errorf("%s %s: %d want %d\n%s", tc.method, tc.path, w.Code, tc.want, w.Body)
		}
	}
	for _, remote := range []bool{true, false} {
		req := httptest.NewRequest(http.MethodGet, "http://"+s.host+"/api/state", nil)
		req.Header.Set("Authorization", "Bearer token")
		if remote {
			req.Host = "example.org"
		} else {
			req.Header.Set("Sec-Fetch-Site", "cross-site")
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, req)
		if w.Code < 400 {
			t.Fatal("cross-site access")
		}
	}
}

// The test binary acts as a deterministic CLI fixture, never contacting a provider.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == "app-server" {
		args := strings.Join(os.Args[1:], " ")
		for _, flag := range []string{"--stdio", "--disable shell_tool", "--disable multi_agent_v2", "--disable hooks", "--disable plugins", `web_search="disabled"`, "project_doc_max_bytes=0"} {
			if !strings.Contains(args, flag) {
				os.Exit(3)
			}
		}
		if strings.Contains(args, "SELECT") || os.Getenv("OPENAI_API_KEY") != "" {
			os.Exit(4)
		}
		os.Exit(fakeCodex())
	}
	os.Exit(m.Run())
}

func TestReviewProtocol(t *testing.T) {
	c := testCatalog(t)
	path, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("OPENAI_API_KEY", "do-not-pass")
	r := reviewer{binary: path, home: filepath.Join(t.TempDir(), "ready")}
	defer r.close()
	s := submission{ID: "01.01.01.01", Answers: map[string]string{"01.01.01.01": "SELECT 12"}}
	got, err := r.review(context.Background(), c, s)
	if err != nil || got.Items[0].Status != "revise" || got.Model != "train" || got.Effort != "medium" {
		t.Fatal(err, got)
	}
	p := r.app
	s.Answers[s.ID] = "SELECT 12 -- invalid"
	if _, err := r.review(context.Background(), c, s); err != errResult {
		t.Fatal(err)
	}
	if p != r.app {
		t.Fatal("app-server not reused")
	}
	s.ID = "01.01.01"
	if _, _, _, err := s.prepare(c); err != errInvalid {
		t.Fatal("accepted partial exam")
	}
	s.Answers["01.01.01.02"] = "-- второй ответ"
	_, ids, full, err := s.prepare(c)
	if err != nil || !full || len(ids) != 2 {
		t.Fatal(err, ids)
	}
	got.Items = append(got.Items, reviewItem{ID: ids[1], Status: "ok", Note: "Точно"})
	got.Scores = []int{45, 20, 10, 6, 5}
	if !got.valid(ids, true) {
		t.Fatal(got)
	}
	got.Scores[0] = 46
	if got.valid(ids, true) {
		t.Fatal("overscore")
	}
	got.Scores[0] = 44
	got.Items[1] = got.Items[0]
	if got.valid(ids, true) {
		t.Fatal("duplicate task")
	}
	if !json.Valid(reviewSchema) {
		t.Fatal("invalid output schema")
	}
}
