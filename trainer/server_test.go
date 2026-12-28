package main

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
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/testkit"
	"sqllearn/trainer/internal/tutor"
)

func TestLocalAPI(t *testing.T) {
	db, err := profile.Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	s := server{store: db, tutor: tutor.New(db, &codex.Client{}), token: "token", host: "127.0.0.1:4567", reviewer: &codex.Client{}}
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

func TestLessonPreviewAndPersistence(t *testing.T) {
	dir, c := t.TempDir(), testkit.Catalog(t)
	db, err := profile.Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	s := server{store: db, tutor: tutor.New(db, nil)}
	raw, _ := json.Marshal(testkit.Lesson(nil))
	req := httptest.NewRequest("POST", "/api/lesson/preview", bytes.NewReader(raw))
	w := httptest.NewRecorder()
	s.preview(w, req)
	var u course.Unit
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &u) != nil || u.Kind != "import" || len(db.Read().Profile.Units) != 0 {
		t.Fatal("unexpected preview", w.Code)
	}
	p := profile.NewProgress()
	p.Units = []course.Unit{u}
	p.Current = "P01.01.02"
	p.Read["personal/P01/01.md"] = true
	if _, err := db.Save(profile.Patch{Replace: &p}); err != nil {
		t.Fatal(err)
	}
	db.Close()
	db, err = profile.Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	snap, active := db.Material()
	if material, ok := active.Practice("P01.01"); !ok || snap.Revision != 1 || snap.Profile.Current != p.Current || len(material.Tasks) != 12 || c.HasTask(p.Current) {
		t.Fatal("personal course was lost or changed the bundled catalog")
	}

	if _, err := c.Extend([]course.Unit{u, u}); err == nil {
		t.Fatal("duplicate unit accepted")
	}
	child := course.Unit{ID: "P02", Kind: "retake", From: "P01.01", Created: 100, AttemptAt: 99, Focus: []int{2}, Content: testkit.Lesson([]int{2})}
	if _, err := c.Extend([]course.Unit{u, child}); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Extend([]course.Unit{child}); err == nil {
		t.Fatal("orphaned retake accepted")
	}
}
