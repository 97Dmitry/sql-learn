package main

import (
	"context"
	"encoding/json"
	"io/fs"
	"mime"
	"net/http"
	"strings"

	"sqllearn/trainer/internal/codex"
	"sqllearn/trainer/internal/lab"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/strictjson"
	"sqllearn/trainer/internal/tutor"
)

type server struct {
	store    *profile.Store
	reviewer *codex.Client
	tutor    *tutor.Service
	lab      *lab.Manager
	host     string
	token    string
	stop     context.CancelFunc
}

func reply(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

func problem(w http.ResponseWriter, status int, message string) {
	reply(w, status, map[string]string{"error": message})
}

func (s *server) save(w http.ResponseWriter, r *http.Request) {
	var d profile.Patch
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, profile.SizeLimit+1024), &d) != nil {
		problem(w, 400, "Неверный формат сохранения или превышен предел 48 МиБ.")
		return
	}
	rev, err := s.store.Save(d)
	switch err {
	case nil:
		if d.Replace != nil {
			// Return precisely what this revision committed, even if another tab
			// saves a newer revision before the caller processes our reply.
			reply(w, 200, profile.Snapshot{Revision: rev, Profile: *d.Replace})
		} else {
			reply(w, 200, map[string]uint64{"revision": rev})
		}
	case profile.ErrConflict:
		problem(w, 409, "Другая вкладка уже сохранила изменения. Скачайте свою копию и обновите страницу.")
	case profile.ErrInvalid:
		problem(w, 422, "Профиль несовместим с этой версией курса.")
	case profile.ErrFull:
		problem(w, 413, "Профиль больше 48 МиБ. Выгрузите копию и очистите старые версии.")
	default:
		problem(w, 500, "Не удалось записать профиль. Проверьте свободное место и права на каталог.")
	}
}

func (s *server) handler(files fs.FS) http.Handler {
	mux := http.NewServeMux()
	if s.lab != nil {
		s.labRoutes(mux)
	}
	mux.HandleFunc("GET /api/state", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, s.store.Read())
	})
	for _, action := range []string{"", "login", "cancel", "logout"} {
		route := "GET /api/codex"
		if action != "" {
			route = "POST /api/codex/" + action
		}
		mux.HandleFunc(route, func(w http.ResponseWriter, r *http.Request) {
			state, err := s.reviewer.Account(r.Context(), action)
			if err != nil {
				code, text := reviewError(err)
				problem(w, code, text)
				return
			}
			reply(w, 200, state)
		})
	}
	mux.HandleFunc("POST /api/save", s.save)
	mux.HandleFunc("POST /api/review", s.review)

	mux.HandleFunc("GET /api/lesson/schema", func(w http.ResponseWriter, r *http.Request) { reply(w, 200, s.tutor.LessonFormat()) })
	mux.HandleFunc("POST /api/lesson", s.generateLesson)
	mux.HandleFunc("POST /api/lesson/preview", s.preview)
	mux.HandleFunc("POST /api/shutdown", func(w http.ResponseWriter, r *http.Request) {
		reply(w, 200, true)
		s.stop()
	})
	assets := http.FileServerFS(files)
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		// No directory listings. Windows MIME registrations vary between machines.
		if r.URL.Path != "/" && strings.HasSuffix(r.URL.Path, "/") {
			http.NotFound(w, r)
			return
		}
		switch {
		case strings.HasSuffix(r.URL.Path, ".wasm"):
			w.Header().Set("Content-Type", "application/wasm")
		case strings.HasSuffix(r.URL.Path, ".js"):
			w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		case strings.HasSuffix(r.URL.Path, ".css"):
			w.Header().Set("Content-Type", "text/css; charset=utf-8")
		case strings.HasSuffix(r.URL.Path, ".txt"):
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		case r.URL.Path == "/bundle/sql-learn-lab.zip":
			w.Header().Set("Content-Type", "application/zip")
			w.Header().Set("Content-Disposition", `attachment; filename="sql-learn-lab.zip"`)
		}
		assets.ServeHTTP(w, r)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Referrer-Policy", "no-referrer")
		h.Set("Cross-Origin-Resource-Policy", "same-origin")
		h.Set("Content-Security-Policy", "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'")
		h.Set("Cache-Control", "no-store")
		if r.Host != s.host || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != "http://"+s.host) {
			http.Error(w, "Только локальный доступ.", 403)
			return
		}
		// Check every API route, including paths normalized by ServeMux.
		if strings.HasPrefix(r.URL.Path, "/api/") {
			site := r.Header.Get("Sec-Fetch-Site")
			if (site != "" && site != "same-origin") || s.token == "" || r.Header.Get("Authorization") != "Bearer "+s.token {
				problem(w, 401, "Откройте ссылку из окна запущенного SQL Learn.")
				return
			}
			if r.Method == "POST" {
				mt, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
				if mt != "application/json" {
					problem(w, 415, "Ожидается JSON.")
					return
				}
			}
		}
		mux.ServeHTTP(w, r)
	})
}
