package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/testkit"
)

func TestLocalAPI(t *testing.T) {
	db, err := profile.Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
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
	c := testkit.Catalog(t)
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
	if _, _, _, err := s.prepare(c); err != course.ErrAnswers {
		t.Fatal("accepted partial exam")
	}
	s.Answers["01.01.01.02"] = "-- второй ответ"
	_, ids, full, err := s.prepare(c)
	if err != nil || !full || len(ids) != 2 {
		t.Fatal(err, ids)
	}
	got.Items = append(got.Items, course.ReviewItem{ID: ids[1], Status: "ok", Note: "Точно"})
	got.Scores = []int{45, 20, 10, 6, 5}
	if !got.Valid(ids, true) {
		t.Fatal(got)
	}
	got.Scores[0] = 46
	if got.Valid(ids, true) {
		t.Fatal("overscore")
	}
	got.Scores[0] = 44
	got.Items[1] = got.Items[0]
	if got.Valid(ids, true) {
		t.Fatal("duplicate task")
	}
	if !json.Valid(reviewSchema) {
		t.Fatal("invalid output schema")
	}
}
