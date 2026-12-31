package lab

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"os"

	"sqllearn/trainer/internal/platform"
	"sqllearn/trainer/internal/strictjson"
)

// The resource journal is deliberately separate from exportable learning
// progress. A profile import cannot redirect Docker actions to another lab.
type journal struct {
	Engine  string    `json:"engine"`
	Current *resource `json:"current,omitempty"`
	// During preparation this is an unpublished candidate. After the atomic
	// switch it is the old, explicitly retired generation awaiting removal.
	Pending *resource `json:"pending,omitempty"`
}

func (l *Manager) journal() (state journal, err error) {
	info, err := os.Lstat(l.path)
	if errors.Is(err, os.ErrNotExist) {
		return state, nil
	}
	if err != nil || !info.Mode().IsRegular() || info.Size() > 4096 {
		return state, errOwner
	}
	raw, err := os.ReadFile(l.path)
	if err != nil || strictjson.Decode(bytes.NewReader(raw), &state) != nil || state.Engine == "" ||
		state.Current != nil && (!state.Current.valid() || state.Current.Container == "") ||
		state.Pending != nil && (!state.Pending.valid() || state.Current != nil && state.Current.ID == state.Pending.ID) {
		return journal{}, errOwner
	}
	return state, nil
}

func (l *Manager) save(state journal) error {
	raw, err := json.Marshal(state)
	if err == nil {
		err = platform.WritePrivate(l.path, raw)
	}
	if err != nil {
		return errors.New("Не удалось записать параметры лаборатории Docker в каталог профиля. Проверь права на запись и свободное место на диске.")
	}
	return nil
}

type Status struct {
	State      string `json:"state"`
	Generation string `json:"generation"`
	Name       string `json:"name,omitempty"`
	Volume     string `json:"volume,omitempty"`
	Pending    string `json:"pending,omitempty"`
	Message    string `json:"message,omitempty"`
}

func (s journal) status(ctx context.Context, d dockerCLI) (Status, error) {
	out := Status{State: "empty"}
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

func (s journal) docker(ctx context.Context) (dockerCLI, string, error) {
	d, id, err := connectDocker(ctx)
	if err == nil && s.Engine != "" && s.Engine != id {
		return d, id, errors.New("Выбран другой Docker Engine. Переключись на тот локальный экземпляр Docker, в котором ты создал лабораторию.")
	}
	return d, id, err
}
