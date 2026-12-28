// Package lab manages an isolated Docker PostgreSQL instance and its live SQL sessions.
package lab

import (
	"context"
	"errors"
	"io/fs"
	"path/filepath"
	"sync"
)

// Manager owns one profile's cluster. control excludes lifecycle changes
// while queries run; mu protects the session registry within a generation.
type Manager struct {
	path     string
	assets   fs.FS
	control  sync.RWMutex
	mu       sync.Mutex
	sessions map[string]*session
}

// New opens no Docker connection until the user requests the laboratory.
func New(dir string, assets fs.FS) *Manager {
	return &Manager{path: filepath.Join(dir, "docker-lab.json"), assets: assets, sessions: make(map[string]*session)}
}

// The replacement protocol needs only these operations. In particular it
// cannot discover arbitrary volumes by inspecting the host.
type provisioner interface {
	image(context.Context) (string, error)
	create(ctx context.Context, candidate *resource, seed []byte) error
	start(ctx context.Context, candidate resource, fresh bool) error
	stop(ctx context.Context, retired resource, discard bool) error
}

// Prepare and verify a new volume while the current lab remains intact.
// Save the new pointer before touching any data on the retired volume.
func (l *Manager) replace(ctx context.Context, d provisioner, s *journal) error {
	if s.Pending != nil {
		return errors.New("Сначала заверши очистку неиспользуемого тома.")
	}
	seed, err := fs.ReadFile(l.assets, "bundle/init.sql")
	if err != nil || len(seed) == 0 {
		return errors.New("В сборке отсутствует начальное состояние базы.")
	}
	image, err := d.image(ctx)
	if err != nil {
		return err
	}
	candidate := &resource{ID: randomToken(), Proof: randomToken(), Image: image}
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
	l.CloseSessions()
	// The switch has committed. A failed cleanup stays visible as Pending;
	// rolling back now could point at a partially removed cluster.
	if s.Pending != nil && d.stop(ctx, *s.Pending, true) == nil {
		s.Pending = nil
		return l.save(*s)
	}
	return nil
}

func (l *Manager) resume(ctx context.Context, d dockerCLI, s *journal) error {
	c, volume, err := d.inspect(ctx, *s.Current)
	if err != nil {
		return err
	}
	if !volume {
		return errors.New("Том удалён вне тренажёра. Для новой базы требуется подтверждение сброса.")
	}
	// A manually removed container can be rebuilt from its verified
	// named volume. Never initialize an empty replacement implicitly.
	if c.ID == "" {
		r := *s.Current
		r.Container = ""
		r.Image, err = d.image(ctx)
		if err != nil {
			return err
		}
		if err = d.create(ctx, &r, nil); err != nil {
			return err
		}
		s.Current = &r
		if err = l.save(*s); err != nil {
			return err
		}
	}
	return d.start(ctx, *s.Current, false)
}

// Command carries the generation the user saw and the exact resource
// they confirmed for destructive operations.
type Command struct {
	Generation string `json:"generation"`
	Confirm    string `json:"confirm"`
}

// Manage serializes status checks and lifecycle actions against the journal.
func (l *Manager) Manage(ctx context.Context, action string, in Command) (Status, error) {
	empty := Status{}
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
	switch action {
	case "cleanup":
		if s.Pending == nil || in.Confirm != s.Pending.ID {
			return empty, stale
		}
		if err = d.stop(ctx, *s.Pending, true); err != nil {
			return empty, err
		}
		s.Pending = nil
		err = l.save(s)
	case "reset", "start":
		if action == "reset" && (s.Current == nil || in.Confirm != s.Current.volume()) {
			return empty, stale
		}
		if action == "reset" || s.Current == nil {
			err = l.replace(ctx, d, &s)
		} else {
			err = l.resume(ctx, d, &s)
		}
	case "stop":
		if s.Current == nil || in.Confirm != s.Current.name() {
			return empty, stale
		}
		l.CloseSessions()
		err = d.stop(ctx, *s.Current, false)
	default:
		return empty, stale
	}
	if err != nil {
		return empty, err
	}
	return s.status(ctx, d)
}
