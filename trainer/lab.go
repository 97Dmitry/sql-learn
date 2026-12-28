package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"
)

// The resource journal is deliberately separate from exportable learning
// progress. A profile import cannot redirect Docker actions to another lab.
type labJournal struct {
	Engine  string       `json:"engine"`
	Current *labResource `json:"current,omitempty"`
	// During preparation this is an unpublished candidate. After the atomic
	// switch it is the old, explicitly retired generation awaiting removal.
	Pending *labResource `json:"pending,omitempty"`
}

type laboratory struct {
	path     string
	assets   fs.FS
	control  sync.RWMutex
	mu       sync.Mutex
	sessions map[string]*labSession
}

func newLaboratory(dir string, assets fs.FS) *laboratory {
	return &laboratory{path: filepath.Join(dir, "docker-lab.json"), assets: assets, sessions: make(map[string]*labSession)}
}

func (l *laboratory) journal() (state labJournal, err error) {
	info, err := os.Lstat(l.path)
	if errors.Is(err, os.ErrNotExist) {
		return state, nil
	}
	if err != nil || !info.Mode().IsRegular() || info.Size() > 4096 {
		return state, errOwner
	}
	raw, err := os.ReadFile(l.path)
	if err != nil || decode(bytes.NewReader(raw), &state) != nil || state.Engine == "" ||
		state.Current != nil && (!state.Current.valid() || state.Current.Container == "") ||
		state.Pending != nil && (!state.Pending.valid() || state.Current != nil && state.Current.ID == state.Pending.ID) {
		return labJournal{}, errOwner
	}
	return state, nil
}

func (l *laboratory) save(state labJournal) error {
	raw, err := json.Marshal(state)
	if err == nil {
		err = writePrivate(l.path, raw)
	}
	if err != nil {
		return errors.New("Не удалось сохранить привязку Docker в каталоге профиля. Проверь права и место на диске.")
	}
	return nil
}

type labStatus struct {
	State      string `json:"state"`
	Generation string `json:"generation"`
	Name       string `json:"name,omitempty"`
	Volume     string `json:"volume,omitempty"`
	Pending    string `json:"pending,omitempty"`
	Message    string `json:"message,omitempty"`
}

func (s labJournal) status(ctx context.Context, d dockerCLI) (labStatus, error) {
	out := labStatus{State: "empty"}
	if s.Pending != nil {
		out.Pending = s.Pending.ID
	}
	if s.Current == nil {
		return out, nil
	}
	r := *s.Current
	c, exists, err := d.inspect(ctx, r)
	if err != nil {
		return out, err
	}
	out.Name, out.Volume, out.Generation = r.name(), r.volume(), r.ID
	switch {
	case !exists:
		out.State = "lost"
	case c.State.Running:
		out.State = "running"
	default:
		out.State = "stopped"
	}
	return out, nil
}

func (s labJournal) docker(ctx context.Context) (dockerCLI, string, error) {
	d, id, err := connectDocker(ctx)
	if err == nil && s.Engine != "" && s.Engine != id {
		return d, id, errors.New("Выбран другой Docker Engine. Вернись к локальному движку, на котором создана лаборатория.")
	}
	return d, id, err
}

// Prepare and verify a new volume while the current lab remains intact.
// Save the new pointer before touching any data on the retired volume.
func (l *laboratory) replace(ctx context.Context, d dockerCLI, s *labJournal) error {
	seed, err := fs.ReadFile(l.assets, "bundle/init.sql")
	if err != nil || len(seed) == 0 {
		return errors.New("В сборке отсутствует начальное состояние базы.")
	}
	image, err := d.image(ctx)
	if err != nil {
		return err
	}
	candidate := &labResource{ID: randomToken(), Proof: randomToken(), Image: image}
	s.Pending = candidate
	if err = l.save(*s); err != nil {
		return err
	}
	if err = d.create(ctx, candidate, seed); err != nil {
		return err
	}
	if err = l.save(*s); err != nil {
		return err
	}
	if err = d.start(ctx, *candidate, true); err != nil {
		return err
	}
	s.Pending, s.Current = s.Current, candidate
	if err = l.save(*s); err != nil {
		return err
	}
	l.closeAll()
	return nil
}

type labCommand struct {
	Generation string `json:"generation"`
	Confirm    string `json:"confirm"`
}

func (l *laboratory) manage(ctx context.Context, action string, in labCommand) (labStatus, error) {
	empty := labStatus{}
	if !l.control.TryLock() {
		return empty, errors.New("В лаборатории выполняется операция. Дождись её завершения.")
	}
	defer l.control.Unlock()
	s, err := l.journal()
	if err != nil {
		return empty, err
	}
	d, engine, err := s.docker(ctx)
	if err != nil {
		return empty, err
	}
	s.Engine = engine
	info, err := s.status(ctx, d)
	if err != nil || action == "status" {
		return info, err
	}
	stale := errors.New("Состояние лаборатории изменилось. Обнови статус и проверь выбранный том.")
	if in.Generation != info.Generation {
		return empty, stale
	}
	if action == "cleanup" {
		if s.Pending == nil || in.Confirm != s.Pending.ID {
			return empty, stale
		}
		if err = d.stop(ctx, *s.Pending, true); err != nil {
			return empty, err
		}
		s.Pending = nil
		if err = l.save(s); err != nil {
			return empty, err
		}
		return s.status(ctx, d)
	}
	switch action {
	case "reset", "start":
		if action == "reset" && (s.Current == nil || in.Confirm != s.Current.volume()) {
			return empty, stale
		}
		if action == "reset" || s.Current == nil {
			if s.Pending != nil {
				return empty, errors.New("Сначала заверши очистку неиспользуемого тома.")
			}
			if err = l.replace(ctx, d, &s); err != nil {
				return empty, err
			}
			if s.Pending != nil && d.stop(ctx, *s.Pending, true) == nil {
				s.Pending = nil
				if err = l.save(s); err != nil {
					return empty, err
				}
			}
		} else {
			c, volume, e := d.inspect(ctx, *s.Current)
			if e != nil {
				return empty, e
			}
			if !volume {
				return empty, errors.New("Том удалён вне тренажёра. Для новой базы требуется подтверждение сброса.")
			}
			// A manually removed container can be rebuilt from its verified
			// named volume. Never initialize an empty replacement implicitly.
			if c.ID == "" {
				r := *s.Current
				r.Container = ""
				r.Image, err = d.image(ctx)
				if err != nil {
					return empty, err
				}
				if err = d.create(ctx, &r, nil); err != nil {
					return empty, err
				}
				s.Current = &r
				if err = l.save(s); err != nil {
					return empty, err
				}
			}
			if err = d.start(ctx, *s.Current, false); err != nil {
				return empty, err
			}
		}
	case "stop":
		if s.Current == nil || in.Confirm != s.Current.name() {
			return empty, stale
		}
		l.closeAll()
		if err = d.stop(ctx, *s.Current, false); err != nil {
			return empty, err
		}
	default:
		return empty, stale
	}
	return s.status(ctx, d)
}

func (l *laboratory) routes(mux *http.ServeMux) {
	for _, action := range []string{"status", "start", "stop", "reset", "cleanup"} {
		pattern := "POST /api/lab/" + action
		if action == "status" {
			pattern = "GET /api/lab"
		}
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			var in labCommand
			if action != "status" && decode(http.MaxBytesReader(w, r.Body, 1024), &in) != nil {
				problem(w, 400, "Проверь параметры лаборатории.")
				return
			}
			duration := 4 * time.Minute
			if action == "status" {
				duration = 12 * time.Second
			}
			ctx, cancel := context.WithTimeout(r.Context(), duration)
			defer cancel()
			state, err := l.manage(ctx, action, in)
			if err != nil {
				if action == "status" {
					reply(w, 200, labStatus{State: "unavailable", Message: err.Error()})
				} else {
					problem(w, 409, err.Error())
				}
				return
			}
			reply(w, 200, state)
		})
	}
	mux.HandleFunc("POST /api/lab/query", l.query)
	mux.HandleFunc("POST /api/lab/disconnect", l.disconnect)
}
