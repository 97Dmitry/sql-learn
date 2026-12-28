package main

import (
	"context"
	"net/http"
	"time"

	"sqllearn/trainer/internal/lab"
	"sqllearn/trainer/internal/strictjson"
)

func (s *server) labRoutes(mux *http.ServeMux) {
	for _, action := range []string{"status", "start", "stop", "reset", "cleanup"} {
		pattern := "POST /api/lab/" + action
		if action == "status" {
			pattern = "GET /api/lab"
		}
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			var in lab.Command
			if action != "status" && strictjson.Decode(http.MaxBytesReader(w, r.Body, 1024), &in) != nil {
				problem(w, 400, "Проверь параметры лаборатории.")
				return
			}
			duration := 4 * time.Minute
			if action == "status" {
				duration = 12 * time.Second
			}
			ctx, cancel := context.WithTimeout(r.Context(), duration)
			defer cancel()
			state, err := s.lab.Manage(ctx, action, in)
			if err != nil {
				if action == "status" {
					reply(w, 200, lab.Status{State: "unavailable", Message: err.Error()})
				} else {
					problem(w, 409, err.Error())
				}
				return
			}
			reply(w, 200, state)
		})
	}
	mux.HandleFunc("POST /api/lab/query", s.query)
	mux.HandleFunc("POST /api/lab/disconnect", s.disconnect)
}

func (s *server) disconnect(w http.ResponseWriter, r *http.Request) {
	var request struct {
		Sessions []string `json:"sessions"`
	}
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, 1024), &request) != nil || len(request.Sessions) > 4 {
		problem(w, 400, "Проверь список сеансов.")
		return
	}
	for _, key := range request.Sessions {
		s.lab.Disconnect(key)
	}
	reply(w, 200, true)
}

func (s *server) query(w http.ResponseWriter, r *http.Request) {
	var q lab.Query
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, 512<<10), &q) != nil {
		problem(w, 400, lab.ErrInvalidQuery.Error())
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 75*time.Second)
	defer cancel()
	a, err := s.lab.Execute(ctx, q)
	if err == lab.ErrInvalidQuery {
		problem(w, 400, err.Error())
		return
	}
	if err != nil {
		problem(w, 409, err.Error())
		return
	}
	reply(w, 200, a)
}
