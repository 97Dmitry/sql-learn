package httpapi_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"sqllearn/trainer/internal/codex"
	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/httpapi"
	"sqllearn/trainer/internal/lab"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/testkit"
	"sqllearn/trainer/internal/tutor"
)

const host = "127.0.0.1:4567"

func application(t *testing.T, dir string) http.Handler {
	t.Helper()
	store, err := profile.Open(dir, testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { store.Close() })
	client := new(codex.Client) // No executable, credentials or external calls.
	files := fstest.MapFS{"index.html": {Data: []byte("OK")}}
	api := httpapi.API{
		Store: store, Codex: client, Tutor: tutor.New(store, client), Lab: lab.New(dir, files),
		Shutdown: func() { t.Fatal("unexpected shutdown") },
	}
	return api.Handler(host, "token", files)
}

func TestLocalAPI(t *testing.T) {
	h := application(t, t.TempDir())
	for _, tc := range []struct {
		method, path, key, origin, body string
		want                            int
	}{
		{"GET", "/", "", "", "", 200},
		{"GET", "/assets/", "", "", "", 404},
		{"POST", "/", "", "", "", 405},
		{"GET", "/api/state", "", "", "", 401},
		{"GET", "/api/lesson/schema", "", "", "", 401},
		{"POST", "/api/codex/login", "", "", "{}", 401},
		{"POST", "/api/lab/reset", "", "", "{}", 401},
		{"POST", "/api/lab/query", "", "", "{}", 401},
		{"POST", "/api/shutdown", "invalid", "", "{}", 401},
		{"GET", "/api/state", "token", "https://example.org", "", 403},
		{"GET", "/api/state", "token", "", "", 200},
		{"GET", "/api/lesson/schema", "token", "http://" + host, "", 200},
		{"POST", "/api/lab/query", "token", "", "{}", 400},
		{"POST", "/api/lesson/preview", "token", "", `{"unknown":"data"}`, 400},
		{"POST", "/api/lesson", "token", "", `{"kind":"retake","from":"missing"}`, 422},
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
		req := httptest.NewRequest(tc.method, "http://"+host+tc.path, strings.NewReader(tc.body))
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
		req := httptest.NewRequest(http.MethodGet, "http://"+host+"/api/state", nil)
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

func request(t *testing.T, h http.Handler, method, path string, input, result any) {
	t.Helper()
	raw, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest(method, "http://"+host+path, bytes.NewReader(raw))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer token")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != http.StatusOK || json.Unmarshal(w.Body.Bytes(), result) != nil {
		t.Fatalf("%s %s: unexpected response (status %d)", method, path, w.Code)
	}
}

func TestUnsupportedProfileImportLeavesStateUntouched(t *testing.T) {
	h := application(t, t.TempDir())
	p := profile.NewProgress()
	p.Format, p.Current = 1, "01.01.01.01"
	p.Settings.Indent = 2
	body, err := json.Marshal(profile.Patch{Replace: &p})
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("POST", "http://"+host+"/api/save", bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer token")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != http.StatusUnprocessableEntity {
		t.Fatalf("unexpected status %d", w.Code)
	}
	var current profile.Snapshot
	request(t, h, "GET", "/api/state", nil, &current)
	if current.Revision != 0 || current.Profile.Current != "warmup" || current.Profile.Settings.Indent != profile.NewProgress().Settings.Indent {
		t.Fatal("rejected import changed the profile")
	}
}

func TestLessonPreviewAndPersistence(t *testing.T) {
	dir := t.TempDir()
	t.Run("import", func(t *testing.T) {
		h := application(t, dir)
		var unit course.Unit
		request(t, h, "POST", "/api/lesson/preview", testkit.Lesson(nil), &unit)
		var current profile.Snapshot
		request(t, h, "GET", "/api/state", nil, &current)
		if unit.Kind != "import" || unit.ID != "P01" || current.Revision != 0 || len(current.Profile.Units) != 0 {
			t.Fatal("unexpected preview or premature save")
		}
		p := current.Profile
		p.Units = []course.Unit{unit}
		p.Current = "P01.01.02"
		p.Read["personal/P01/01.md"] = true
		var saved profile.Snapshot
		request(t, h, "POST", "/api/save", profile.Patch{Replace: &p}, &saved)
		if saved.Revision != 1 || saved.Profile.Current != p.Current {
			t.Fatal("replace did not return its committed snapshot")
		}
	})
	h := application(t, dir)
	var snap profile.Snapshot
	request(t, h, "GET", "/api/state", nil, &snap)
	if snap.Revision != 1 || snap.Profile.Current != "P01.01.02" || !snap.Profile.Read["personal/P01/01.md"] ||
		len(snap.Profile.Units) != 1 || len(snap.Profile.Units[0].Content.Tasks) != 12 {
		t.Fatal("personal course was lost on restart")
	}
}
