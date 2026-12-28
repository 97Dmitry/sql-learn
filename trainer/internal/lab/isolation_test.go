package lab

import (
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"testing/fstest"
)

func TestDockerIsolation(t *testing.T) {
	for _, host := range []string{"tcp://127.0.0.1:2375", "ssh://host", "npipe:////server/pipe/docker_engine", "http://localhost", ""} {
		if localEngine(host) {
			t.Fatal("unexpected endpoint", host)
		}
	}
	for _, host := range []string{"unix:///var/run/docker.sock", "npipe:////./pipe/dockerDesktopLinuxEngine"} {
		if !localEngine(host) {
			t.Fatal("supported endpoint rejected")
		}
	}
	r := resource{ID: randomToken(), Proof: randomToken(), Image: "sha256:" + strings.Repeat("0", 64), Container: strings.Repeat("1", 64)}
	v := volumeInfo{Name: r.volume(), Driver: "local", Scope: "local", Labels: map[string]string{ownerLabel: r.Proof}}
	if !v.owned(r) {
		t.Fatal("valid lab volume")
	}
	v.Options = map[string]string{"type": "none"}
	if v.owned(r) {
		t.Fatal("bind-backed volume accepted")
	}
	v.Options = nil
	v.Labels[ownerLabel] = "foreign"
	if v.owned(r) {
		t.Fatal("foreign volume accepted")
	}
	c := containerInfo{ID: r.Container, Name: "/" + r.name(), Image: r.Image}
	c.Config.Labels = map[string]string{ownerLabel: r.Proof}
	c.HostConfig.NetworkMode = "none"
	if err := json.Unmarshal([]byte(`[{"Type":"volume","Driver":"local","Destination":"/var/lib/postgresql","Name":"`+r.volume()+`","RW":true}]`), &c.Mounts); err != nil {
		t.Fatal(err)
	}
	if !c.owned(r) {
		t.Fatal("valid lab container")
	}
	for _, change := range []func(*containerInfo){
		func(c *containerInfo) { c.ID = strings.Repeat("2", 64) },
		func(c *containerInfo) { c.Image = "wrong" },
		func(c *containerInfo) { c.HostConfig.Privileged = true },
		func(c *containerInfo) { c.HostConfig.NetworkMode = "bridge" },
		func(c *containerInfo) { c.HostConfig.Binds = []string{"/tmp"} },
		func(c *containerInfo) { c.Mounts = nil },
		func(c *containerInfo) { c.Config.Labels = nil },
	} {
		other := c
		change(&other)
		if other.owned(r) {
			t.Fatal("unverified container accepted")
		}
	}
	l := New(t.TempDir(), fstest.MapFS{})
	if err := l.save(journal{Engine: "x", Current: &r, Pending: &r}); err != nil {
		t.Fatal(err)
	}
	if _, err := l.journal(); !errors.Is(err, errOwner) {
		t.Fatal("overlapping generations accepted")
	}
	query := Query{Generation: r.ID, SQL: "SELECT 1", Slot: "admin"}
	if query.valid() {
		t.Fatal("admin without explicit consent")
	}
	query.Admin = true
	if !query.valid() {
		t.Fatal("admin confirmation rejected")
	}
	query.Slot = "A"
	if query.valid() {
		t.Fatal("admin flag accepted for student session")
	}
	query.Admin = false
	query.SQL = "SELECT 1\x00"
	if query.valid() {
		t.Fatal("protocol terminator accepted")
	}
}
