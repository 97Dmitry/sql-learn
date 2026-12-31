package profile

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sync"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/platform"
	"sqllearn/trainer/internal/strictjson"
)

const (
	SizeLimit   = 48 << 20
	maxRevision = 1<<53 - 1 // JSON revisions must remain exact JavaScript integers.
)

var (
	ErrConflict = errors.New("профиль изменён в другой вкладке")
	ErrInvalid  = errors.New("некорректное содержимое профиля")
	ErrFull     = errors.New("достигнут предел размера профиля")
)

// Store serializes commits to a single profile directory. The file lock
// excludes other processes; Revision arbitrates edits from different tabs.
type Store struct {
	mu     sync.Mutex
	lock   *os.File
	path   string
	base   *course.Catalog
	active *course.Catalog
	value  Snapshot
}

func (s *Store) Close() error { return s.lock.Close() }
func (s *Store) Path() string { return s.path }

// Open holds an exclusive file lock until Close. A malformed profile is left
// untouched so that the user can recover it outside the application.
func Open(dir string, c *course.Catalog) (*Store, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	lock, err := platform.LockProfile(filepath.Join(dir, "profile.lock"))
	if err != nil {
		return nil, fmt.Errorf("профиль недоступен. Закрой вторую копию SQL Learn или укажи другой каталог параметром -data: %w", err)
	}
	s := &Store{path: filepath.Join(dir, "profile-v2.json"), lock: lock, base: c, active: c}
	if err := s.load(); err != nil {
		lock.Close()
		return nil, fmt.Errorf("%s: %w. Файл не изменился. Для нового профиля укажи другой каталог параметром -data", s.path, err)
	}
	return s, nil
}

func (s *Store) load() error {
	// Only a missing directory entry means the user has no profile.
	info, err := os.Lstat(s.path)
	if errors.Is(err, os.ErrNotExist) {
		s.value.Profile = NewProgress()
		return nil
	}
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() {
		return ErrInvalid
	}
	file, err := os.Open(s.path)
	if err != nil {
		return err
	}
	defer file.Close()
	b, err := io.ReadAll(io.LimitReader(file, SizeLimit+1))
	if err != nil {
		return err
	}
	if len(b) > SizeLimit || strictjson.Decode(bytes.NewReader(b), &s.value) != nil ||
		s.value.Revision > maxRevision || s.value.Profile.Format != currentFormat {
		return ErrInvalid
	}
	s.active, err = s.base.Extend(s.value.Profile.Units)
	if err != nil {
		return err
	}
	if !s.value.Profile.valid(s.active) {
		return ErrInvalid
	}
	return nil
}

// Read returns an immutable snapshot. Later commits do not mutate it.
func (s *Store) Read() Snapshot {
	current, _ := s.Material()
	return current
}

// Material returns a revision and lesson catalog from the same commit. Another
// tab can import a profile that reuses both a lesson ID and an attempt date.
func (s *Store) Material() (Snapshot, *course.Catalog) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.value, s.active
}

// Save takes ownership of the patch's maps and slices on success. The new
// snapshot becomes visible only after the atomic file replacement succeeds.
func (s *Store) Save(d Patch) (Snapshot, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if d.Revision != s.value.Revision {
		return Snapshot{}, ErrConflict
	}
	if d.Revision == maxRevision {
		return Snapshot{}, ErrInvalid // Never write a revision that load would reject.
	}
	next := Snapshot{d.Revision + 1, s.value.Profile.apply(d)}
	active := s.active
	if d.Replace != nil {
		if next.Profile.Format != currentFormat {
			return Snapshot{}, ErrInvalid
		}
		var err error
		active, err = s.base.Extend(next.Profile.Units)
		if err != nil {
			return Snapshot{}, ErrInvalid
		}
	}
	if !next.Profile.valid(active) {
		return Snapshot{}, ErrInvalid
	}
	raw, err := json.Marshal(next)
	if err != nil {
		return Snapshot{}, err
	}
	if len(raw) > SizeLimit {
		return Snapshot{}, ErrFull
	}
	if err = platform.WritePrivate(s.path, raw); err != nil {
		return Snapshot{}, err
	}
	s.value = next
	s.active = active
	return next, nil
}
