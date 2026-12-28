package lab

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
)

type resource struct {
	ID        string `json:"id"`
	Proof     string `json:"proof"`
	Image     string `json:"image"`
	Container string `json:"container,omitempty"`
}

func (r resource) name() string   { return "sql-learn-" + r.ID }
func (r resource) volume() string { return r.name() + "-data" }
func (r resource) valid() bool {
	return tokenPattern.MatchString(r.ID) && tokenPattern.MatchString(r.Proof) &&
		strings.HasPrefix(r.Image, "sha256:") && dockerID.MatchString(r.Image[7:]) &&
		(r.Container == "" || dockerID.MatchString(r.Container))
}

type volumeInfo struct {
	Name, Driver, Scope string
	Labels, Options     map[string]string
}

func (v volumeInfo) owned(r resource) bool {
	return r.valid() && v.Name == r.volume() && v.Driver == "local" && v.Scope == "local" &&
		len(v.Options) == 0 && v.Labels[ownerLabel] == r.Proof
}

type containerInfo struct {
	ID, Name, Image string
	Config          struct{ Labels map[string]string }
	State           struct{ Running, Paused, Restarting bool }
	HostConfig      struct {
		NetworkMode            string
		Privileged, AutoRemove bool
		Binds, CapAdd          []string
		PortBindings           map[string]json.RawMessage
	}
	Mounts []struct {
		Type, Name, Destination, Driver string
		RW                              bool
	}
}

func (c containerInfo) owned(r resource) bool {
	h := c.HostConfig
	if !r.valid() || !dockerID.MatchString(c.ID) || (r.Container != "" && c.ID != r.Container) ||
		c.Name != "/"+r.name() || c.Image != r.Image || c.Config.Labels[ownerLabel] != r.Proof ||
		h.NetworkMode != "none" || h.Privileged || h.AutoRemove || len(h.Binds)+len(h.CapAdd)+len(h.PortBindings) > 0 || len(c.Mounts) != 1 {
		return false
	}
	m := c.Mounts[0]
	return m.Type == "volume" && m.Driver == "local" && m.Name == r.volume() && m.Destination == dataDir && m.RW
}

// Resolve missing resources separately from daemon errors. A matching name
// alone can never authorize a start, a connection or removal.
func (d dockerCLI) inspect(ctx context.Context, r resource) (c containerInfo, volume bool, err error) {
	if !r.valid() {
		return c, false, errOwner
	}
	value, err := d.run(ctx, nil, "volume", "inspect", "--format", "{{json .}}", r.volume())
	if err == nil {
		var v volumeInfo
		if json.Unmarshal([]byte(value), &v) != nil || !v.owned(r) {
			return c, false, errOwner
		}
		volume = true
	} else if !errors.Is(err, errAbsent) {
		return c, false, err
	}
	value, err = d.run(ctx, nil, "container", "inspect", "--format", "{{json .}}", r.name())
	if errors.Is(err, errAbsent) {
		return c, volume, nil
	}
	if err != nil {
		return c, volume, err
	}
	if json.Unmarshal([]byte(value), &c) != nil || !volume || !c.owned(r) {
		return c, volume, errOwner
	}
	if c.State.Paused || c.State.Restarting {
		return c, volume, errors.New("Контейнер приостановлен или перезапускается в Docker. Проверь его состояние.")
	}
	return c, volume, nil
}
