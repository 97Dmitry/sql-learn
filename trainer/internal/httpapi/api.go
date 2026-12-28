// Package httpapi exposes the local browser API and the embedded front end.
// It owns HTTP policy and translates application errors into responses.
package httpapi

import (
	"encoding/json"
	"io/fs"
	"net/http"

	"sqllearn/trainer/internal/codex"
	"sqllearn/trainer/internal/lab"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/tutor"
)

// API borrows these services for the lifetime of the HTTP server. The command
// that creates them also closes them, after the server stops accepting work.
type API struct {
	Store    *profile.Store
	Tutor    *tutor.Service
	Codex    *codex.Client
	Lab      *lab.Manager
	Shutdown func()
}

// Handler serves public assets and a protected API on a single loopback origin.
// The entire API subtree passes through the same authorization check.
func (api API) Handler(host, token string, files fs.FS) http.Handler {
	root := http.NewServeMux()
	root.Handle("/api/", authenticated(token, api.routes()))
	root.Handle("/", assets(files))
	return localOnly(host, root)
}

func (api API) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/state", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, api.Store.Read())
	})
	mux.HandleFunc("POST /api/save", api.save)
	mux.HandleFunc("GET /api/codex", api.account(""))
	for _, action := range []string{"login", "cancel", "logout"} {
		mux.HandleFunc("POST /api/codex/"+action, api.account(action))
	}
	mux.HandleFunc("POST /api/review", api.review)
	mux.HandleFunc("GET /api/lesson/schema", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, api.Tutor.LessonFormat())
	})
	mux.HandleFunc("POST /api/lesson", api.generateLesson)
	mux.HandleFunc("POST /api/lesson/preview", api.preview)
	api.labRoutes(mux)
	mux.HandleFunc("POST /api/shutdown", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, true)
		api.Shutdown()
	})
	return mux
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func problem(w http.ResponseWriter, status int, message string) {
	reply(w, status, map[string]string{"error": message})
}
