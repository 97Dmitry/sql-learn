package lab

import (
	"context"
	"errors"
	"strings"
	"testing"
	"testing/fstest"
)

// Observe the on-disk journal at the points where Docker may leave a new
// volume behind or delete existing student data, even if the process exits.
type testProvisioner struct {
	t                 *testing.T
	manager           *Manager
	old, candidate    resource
	startErr, stopErr error
	retired           bool
}

func (d *testProvisioner) image(context.Context) (string, error) {
	return d.old.Image, nil
}

func (d *testProvisioner) create(_ context.Context, candidate *resource, seed []byte) error {
	s, err := d.manager.journal()
	if err != nil || s.Current == nil || *s.Current != d.old || s.Pending == nil || *s.Pending != *candidate || len(seed) == 0 {
		d.t.Fatal("must record the candidate before creating the volume", err)
	}
	candidate.Container = strings.Repeat("b", 64)
	d.candidate = *candidate
	return nil
}

func (d *testProvisioner) start(_ context.Context, candidate resource, fresh bool) error {
	if !fresh || candidate != d.candidate || candidate.ID == d.old.ID {
		d.t.Fatal("the original cluster was reused or validation was skipped")
	}
	return d.startErr
}

func (d *testProvisioner) stop(_ context.Context, retired resource, discard bool) error {
	s, err := d.manager.journal()
	if err != nil || !discard || retired != d.old || s.Current == nil || *s.Current != d.candidate ||
		s.Pending == nil || *s.Pending != retired {
		d.t.Fatal("retired the wrong cluster or deleted it before committing the switch", err)
	}
	d.retired = true
	return d.stopErr
}

func TestReplacementJournal(t *testing.T) {
	failed := errors.New("simulated failure")
	for _, tc := range []struct {
		name              string
		startErr, stopErr error
	}{
		{"success", nil, nil},
		{"initialization failed", failed, nil},
		{"cleanup failed", nil, failed},
	} {
		t.Run(tc.name, func(t *testing.T) {
			dir := t.TempDir()
			m := New(dir, fstest.MapFS{"bundle/init.sql": {Data: []byte("-- test seed")}})
			old := resource{ID: randomToken(), Proof: randomToken(), Image: "sha256:" + strings.Repeat("0", 64), Container: strings.Repeat("a", 64)}
			s := journal{Engine: "test", Current: &old}
			if err := m.save(s); err != nil {
				t.Fatal(err)
			}
			d := &testProvisioner{t: t, manager: m, old: old, startErr: tc.startErr, stopErr: tc.stopErr}
			if err := m.replace(t.Context(), d, &s); err != tc.startErr {
				t.Fatalf("replace: got %v, want %v", err, tc.startErr)
			}
			reopened, err := New(dir, nil).journal()
			if err != nil || reopened.Current == nil {
				t.Fatal("could not recover active generation", err)
			}
			if tc.startErr != nil {
				if d.retired || *reopened.Current != old || reopened.Pending == nil || *reopened.Pending != d.candidate {
					t.Fatal("failed initialization must preserve the previous generation")
				}
			} else if !d.retired || *reopened.Current != d.candidate || (reopened.Pending != nil) != (tc.stopErr != nil) {
				t.Fatal("a failed cleanup must preserve the new generation and the pending record")
			}
		})
	}
}
