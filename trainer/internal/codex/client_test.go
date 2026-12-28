package codex

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"sqllearn/trainer/internal/llm"
)

func sampleRequest() llm.Request {
	return llm.Request{Role: "test", Instructions: "respond", Schema: []byte(`{"type":"object"}`), Payload: []byte(`{"sentinel":"query"}`)}
}

func testClient(t *testing.T, name string) *Client {
	t.Helper()
	path, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	c := New(path, filepath.Join(t.TempDir(), name))
	t.Cleanup(c.Close)
	return c
}

func TestRejectedThreadReceivesNoPayload(t *testing.T) {
	for _, tc := range []struct {
		name string
		want error
	}{
		{"managed", ErrUnavailable},
		{"managed-thread", ErrUnavailable},
		{"other-model", llm.ErrSelection},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c := testClient(t, tc.name)
			if _, err := c.Generate(context.Background(), sampleRequest()); err != tc.want {
				t.Fatalf("got %v, want %v", err, tc.want)
			}
			if _, err := os.Stat(filepath.Join(c.home, "turns")); !os.IsNotExist(err) {
				t.Fatal("sent a payload to a rejected thread")
			}
		})
	}
}

func TestAppServerLifecycle(t *testing.T) {
	t.Setenv("OPENAI_API_KEY", "do-not-pass")
	r := testClient(t, "login")
	ctx := context.Background()
	state, err := r.Account(ctx, "")
	if err != nil || state.Status != "login" || len(state.Models) != 2 || state.Models[0].ID != "train" {
		t.Fatal(state, err)
	}
	p := r.app
	state, err = r.Account(ctx, "login")
	if err != nil || state.Login == nil || state.Login.UserCode != "EXAMPLE" {
		t.Fatal(state, err)
	}
	state, err = r.Account(ctx, "")
	if err != nil || state.Status != "ready" || state.Login != nil {
		t.Fatal(state, err)
	}
	s := sampleRequest()
	if v, err := r.Generate(ctx, s); err != nil || v.Model != "train" || v.Effort != "medium" {
		t.Fatal("wrong defaults", v, err)
	}
	s.Model, s.Effort = "advanced", "low"
	if _, err := r.Generate(ctx, s); err != llm.ErrSelection {
		t.Fatal("accepted invalid effort", err)
	}
	s.Effort = "high"
	if v, err := r.Generate(ctx, s); err != nil || v.Text != `{"ok":true}` || v.Model != "advanced" || v.Effort != "high" {
		t.Fatal(v, err)
	}
	if state, err = r.Account(ctx, "logout"); err != nil || state.Status != "login" || p != r.app {
		t.Fatal(state, err)
	}
	if _, err := r.Generate(ctx, s); err != ErrLogin {
		t.Fatal("logged-out review", err)
	}
}

func TestInterruptedAndLostTurn(t *testing.T) {
	r := testClient(t, "ready")
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	s := sampleRequest()
	s.Payload = []byte(`{"sentinel":"hold"}`)

	done := make(chan error, 1)
	go func() { _, err := r.Generate(ctx, s); done <- err }()
	for {
		if _, err := os.Stat(filepath.Join(r.home, "started")); err == nil {
			break
		}
		select {
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case err := <-done:
			t.Fatal("stopped early", err)
		case <-time.After(10 * time.Millisecond):
		}
	}
	if _, err := r.Generate(ctx, s); err != ErrBusy {
		t.Fatal(err)
	}
	cancel()
	if err := <-done; err != context.Canceled {
		t.Fatal(err)
	}
	s.Payload = []byte(`{"sentinel":"disconnect"}`)
	if _, err := r.Generate(context.Background(), s); err != ErrUnknown || r.app != nil {
		t.Fatal(err)
	}
	if receipts, err := os.ReadFile(filepath.Join(r.home, "turns")); err != nil || string(receipts) != "xx" {
		t.Fatalf("want one cancelled and one lost turn, got %d: %v", len(receipts), err)
	}
}

func TestRefuseForeignCodexHome(t *testing.T) {
	for _, c := range []struct {
		file, data string
		owned      bool
	}{
		{"other", "user file", false},
		{"config.toml", "[mcp_servers.other]\n", true},
		{"config.toml", "[[skills.config]]\nenabled=true", true},
		{"auth.json", "{}", true},
		{".env", "unused", true},
	} {
		dir := t.TempDir()
		if c.owned && !privateCodexHome(dir) {
			t.Fatal("new profile refused")
		}
		path := filepath.Join(dir, c.file)
		if err := os.WriteFile(path, []byte(c.data), 0600); err != nil {
			t.Fatal(err)
		}
		if privateCodexHome(dir) {
			t.Errorf("foreign configuration accepted: %s", c.file)
		}
		if data, err := os.ReadFile(path); err != nil || string(data) != c.data {
			t.Fatal("existing file changed")
		}
	}
	dir := t.TempDir()
	link := filepath.Join(t.TempDir(), "home")
	if err := os.Symlink(dir, link); err == nil && privateCodexHome(link) {
		t.Fatal("linked home accepted")
	}
	if !privateCodexHome(dir) || !privateCodexHome(dir) {
		t.Fatal("cannot reopen an owned profile")
	}
}

// Optional compatibility check. No device code, login, thread or turn.
func TestInstalledCodex(t *testing.T) {
	if os.Getenv("SQLLEARN_TEST_CODEX") != "1" {
		t.Skip("optional local CLI")
	}
	r := Client{binary: executable("codex"), home: t.TempDir()}
	defer r.Close()
	p, err := openApp(r.binary, r.home)
	if err != nil {
		t.Fatal("launch", err)
	}
	r.app = p
	ctx, cancel := context.WithTimeout(context.Background(), 40*time.Second)
	defer cancel()
	if err = p.initialize(ctx); err != nil {
		t.Fatal("initialize", p.seq, err)
	}
	if _, err = p.signedIn(ctx); err != nil {
		t.Fatal("account/read", p.seq, err)
	}
	if _, err = p.models(ctx); err != nil {
		t.Log("model/list", p.seq, err)
	}
	state, err := r.Account(context.Background(), "")
	if err != nil || state.Status != "login" {
		t.Fatal(state.Status, err)
	}
	t.Logf("%d visible models before login; volatile=%t", len(state.Models), state.Transient)
	r.Close()
	if !privateCodexHome(r.home) {
		t.Fatal("installed CLI changed the isolated profile format")
	}
}
