package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"sync"
)

const (
	profileLimit = 48 << 20
	answerLimit  = 64 << 10
	historyLimit = 20
)

var (
	errConflict = errors.New("профиль изменён в другой вкладке")
	errInvalid  = errors.New("некорректное содержимое профиля")
	errFull     = errors.New("достигнут предел размера профиля")
)

type options struct {
	Theme    string `json:"theme"`
	FontSize int    `json:"fontSize"`
	Wrap     bool   `json:"wrap"`
	Suggest  bool   `json:"suggest"`
	Indent   int    `json:"indent"`
	Model    string `json:"model"`
	Effort   string `json:"effort"`
}

type version struct {
	At      int64    `json:"at"`
	Code    string   `json:"code"`
	Kind    string   `json:"kind"`
	Summary string   `json:"summary,omitempty"`
	Review  *verdict `json:"review,omitempty"`
}

type work struct {
	Code    string    `json:"code"`
	Updated int64     `json:"updated"`
	Star    bool      `json:"star"`
	Done    bool      `json:"done"`
	History []version `json:"history"`
}

type assessment struct {
	At      int64             `json:"at"`
	Answers map[string]string `json:"answers"`
	Review  verdict           `json:"review"`
}

type profile struct {
	Format    int                     `json:"format"`
	Current   string                  `json:"current"`
	Settings  options                 `json:"settings"`
	Read      map[string]bool         `json:"read"`
	Tasks     map[string]work         `json:"tasks"`
	Practices map[string][]assessment `json:"practices"`
	Units     []unit                  `json:"units,omitempty"`
}

type snapshot struct {
	Revision uint64  `json:"revision"`
	Profile  profile `json:"profile"`
}

// Changes are merged only against the revision the browser actually edited.
// A nil value deletes that entry. Replace is used only for an import or full reset.
type patch struct {
	Revision  uint64                  `json:"revision"`
	Current   string                  `json:"current,omitempty"`
	Settings  *options                `json:"settings,omitempty"`
	Read      map[string]bool         `json:"read,omitempty"`
	Tasks     map[string]*work        `json:"tasks,omitempty"`
	Practices map[string][]assessment `json:"practices,omitempty"`
	Replace   *profile                `json:"replace,omitempty"`
}

func fresh() profile {
	return profile{
		Format: 1, Current: "warmup",
		Settings: options{Theme: "light", FontSize: 15, Wrap: true, Suggest: true, Indent: 4},
		Read:     map[string]bool{}, Tasks: map[string]work{}, Practices: map[string][]assessment{},
	}
}

func (p profile) valid(c *catalog) bool {
	o := p.Settings
	if _, ok := c.tasks[p.Current]; !ok || p.Format != 1 || p.Tasks == nil || p.Read == nil || p.Practices == nil ||
		(o.Theme != "light" && o.Theme != "dark" && o.Theme != "system") ||
		!validChoice(o.Model, o.Effort) || o.FontSize < 12 || o.FontSize > 22 || (o.Indent != 2 && o.Indent != 4) {
		return false
	}
	for key := range p.Read {
		if !c.docs[key] {
			return false
		}
	}
	for id, w := range p.Tasks {
		if _, ok := c.tasks[id]; !ok || w.History == nil || len(w.History) > historyLimit || len(w.Code) > answerLimit || !timestamp(w.Updated) {
			return false
		}
		for _, v := range w.History {
			if !timestamp(v.At) || len(v.Code) > answerLimit || len(v.Summary) > 2048 {
				return false
			}
			switch v.Kind {
			case "review":
				if v.Review == nil || !v.Review.valid([]string{id}, false) {
					return false
				}
			case "run", "error", "save", "restore", "reset", "match", "mismatch":
				if v.Review != nil {
					return false
				}
			default:
				return false
			}
		}
	}
	type source struct {
		id string
		at int64
	}
	linked := make(map[source]unit)
	for _, u := range p.Units {
		if u.Kind == "retake" {
			k := source{u.From, u.AttemptAt}
			if _, exists := linked[k]; exists {
				return false
			}
			linked[k] = u
		}
	}
	for id, list := range p.Practices {
		pr, ok := c.practices[id]
		if !ok || list == nil || len(list) > 5+len(linked) {
			return false
		}
		for i, a := range list {
			if !timestamp(a.At) || a.At == 0 || (i > 0 && list[i-1].At <= a.At) ||
				len(a.Answers) != len(pr.Tasks) || !a.Review.valid(pr.ids(), true) {
				return false
			}
			k := source{id, a.At}
			if u, ok := linked[k]; ok {
				score, focus, passed := a.Review.remediation(pr)
				if passed || score != u.Score || !slices.Equal(focus, u.Focus) {
					return false
				}
				delete(linked, k)
			} else if i >= 5 {
				return false
			}
			total := 0
			for key, code := range a.Answers {
				total += len(code)
				if c.tasks[key] != id || !filled(code, answerLimit) || total > 180<<10 {
					return false
				}
			}
		}
	}
	return len(linked) == 0
}

func timestamp(ms int64) bool { return ms >= 0 && ms < 8640000000000000 }

func (p profile) apply(d patch) profile {
	if d.Replace != nil {
		return *d.Replace
	}
	if d.Current != "" {
		p.Current = d.Current
	}
	if d.Settings != nil {
		p.Settings = *d.Settings
	}
	p.Read, p.Tasks, p.Practices = maps.Clone(p.Read), maps.Clone(p.Tasks), maps.Clone(p.Practices)
	for k, done := range d.Read {
		if done {
			p.Read[k] = true
		} else {
			delete(p.Read, k)
		}
	}
	for k, v := range d.Tasks {
		if v == nil {
			delete(p.Tasks, k)
		} else {
			p.Tasks[k] = *v
		}
	}
	for k, v := range d.Practices {
		if v == nil {
			delete(p.Practices, k)
		} else {
			p.Practices[k] = v
		}
	}
	return p
}

type store struct {
	mu      sync.Mutex
	lock    *os.File
	path    string
	catalog *catalog
	active  *catalog
	value   snapshot
}

func decode(r io.Reader, value any) error {
	dec := json.NewDecoder(r)
	dec.DisallowUnknownFields()
	if err := dec.Decode(value); err != nil {
		return err
	}
	if dec.Decode(new(any)) != io.EOF {
		return errInvalid
	}
	return nil
}

func openStore(dir string, c *catalog) (*store, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	lock, err := lockProfile(filepath.Join(dir, "profile.lock"))
	if err != nil {
		return nil, fmt.Errorf("профиль недоступен. Закройте вторую копию SQL Learn или выберите -data: %w", err)
	}
	s := &store{path: filepath.Join(dir, "profile.json"), lock: lock, catalog: c, active: c}
	file, err := os.Open(s.path)
	if errors.Is(err, os.ErrNotExist) {
		s.value.Profile = fresh()
		return s, nil
	}
	if err == nil {
		defer file.Close()
		var b []byte
		b, err = io.ReadAll(io.LimitReader(file, profileLimit+1))
		if err == nil && (len(b) > profileLimit || decode(bytes.NewReader(b), &s.value) != nil ||
			s.value.Revision >= 1<<53) {
			err = errInvalid
		}
		if err == nil {
			s.active, err = c.extend(s.value.Profile.Units)
			if err == nil && !s.value.Profile.valid(s.active) {
				err = errInvalid
			}
		}
	}
	if err != nil {
		lock.Close()
		return nil, fmt.Errorf("%s: %w. Файл сохранён без изменений; для чистого профиля используйте -data с другим каталогом", s.path, err)
	}
	return s, nil
}

func (s *store) read() snapshot {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.value // apply never mutates maps/slices shared with an earlier snapshot
}

// The revision and the lesson catalog must come from the same commit. Another
// tab can import a profile that reuses both a lesson ID and an attempt date.
func (s *store) material() (snapshot, *catalog) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.value, s.active
}

func (s *store) save(d patch) (uint64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if d.Revision != s.value.Revision {
		return 0, errConflict
	}
	next := snapshot{d.Revision + 1, s.value.Profile.apply(d)}
	active := s.active
	if d.Replace != nil {
		var err error
		active, err = s.catalog.extend(next.Profile.Units)
		if err != nil {
			return 0, errInvalid
		}
	}
	if !next.Profile.valid(active) {
		return 0, errInvalid
	}
	raw, err := json.Marshal(next)
	if err != nil {
		return 0, err
	}
	if len(raw) > profileLimit {
		return 0, errFull
	}
	if err = writePrivate(s.path, raw); err != nil {
		return 0, err
	}
	s.value = next
	s.active = active
	return next.Revision, nil
}

func writePrivate(path string, raw []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".profile-*.tmp")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(raw)
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), path)
}
