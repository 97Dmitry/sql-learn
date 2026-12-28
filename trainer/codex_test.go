package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"sqllearn/trainer/internal/testkit"
)

func fakeCodex() int {
	kind := filepath.Base(os.Getenv("CODEX_HOME"))
	browser := kind == "codex-home"
	if browser {
		kind = "login"
	}
	enabled, ready, pending := true, kind != "login", false
	in, out := json.NewDecoder(os.Stdin), json.NewEncoder(os.Stdout)
	send := func(method string, p params) { _ = out.Encode(params{"method": method, "params": p}) }
	end := func(status string) {
		send("turn/completed", params{"threadId": "thread", "turn": params{"id": "turn", "status": status}})
	}
	for {
		var msg rpcFrame
		if in.Decode(&msg) != nil {
			return 0
		}
		data := string(msg.Params)
		reply := params{}
		switch msg.Method {
		case "initialize":
			if !strings.Contains(data, "experimentalApi") {
				return 5
			}
		case "initialized":
			continue
		case "mcpServerStatus/list":
			reply["data"] = []params{}
			if kind == "managed" || (kind == "managed-thread" && strings.Contains(data, `"threadId"`)) {
				reply["data"] = []params{{"name": "external"}}
			}
		case "plugin/installed":
			reply["marketplaces"] = []params{}
		case "skills/list":
			reply["data"] = []params{{"skills": []params{{"path": "/skill", "enabled": enabled}}}}
		case "skills/config/write":
			enabled = false
		case "account/read":
			if enabled {
				return 6
			}
			if ready {
				reply["account"] = params{"type": "chatgpt", "email": "unused@example.org"}
			}
			if pending && kind != "login" {
				send("account/login/completed", params{"loginId": "device", "success": true})
				ready, pending = true, false
			}
			if pending && kind == "login" {
				kind = "finish"
			}
		case "account/login/start":
			pending = true
			reply = params{"type": "chatgptDeviceCode", "loginId": "device", "userCode": "EXAMPLE", "verificationUrl": "https://auth.openai.com/codex/device"}
		case "account/logout":
			ready = false
		case "account/login/cancel":
			pending = false
		case "model/list":
			if strings.Contains(data, "cursor") {
				reply["data"] = []params{{"model": "advanced", "defaultReasoningEffort": "high", "supportedReasoningEfforts": []params{{"reasoningEffort": "high"}}}}
			} else {
				reply["data"] = []params{{"model": "hidden", "hidden": true}, {"id": "other", "model": "train", "isDefault": true, "defaultReasoningEffort": "medium", "supportedReasoningEfforts": []params{{"reasoningEffort": "medium"}, {"reasoningEffort": "low"}}}}
				reply["nextCursor"] = "page2"
			}
		case "thread/start":
			if !strings.Contains(data, `"ephemeral":true`) || !strings.Contains(data, "read-only") ||
				!strings.Contains(data, "never") || !strings.Contains(data, "model_reasoning_effort") {
				return 7
			}
			reply["thread"] = params{"id": "thread"}
		case "turn/start":
			if (!browser && (!strings.Contains(data, "SELECT 12") || !strings.Contains(data, "Проверка вывода"))) || !strings.Contains(data, "products") ||
				!strings.Contains(data, "outputSchema") || !strings.Contains(data, "effort") {
				return 8
			}
			if strings.Contains(data, "advanced") && !strings.Contains(data, `"effort":"high"`) {
				return 9
			}
			if !browser && strings.Contains(data, "disconnect") {
				return 10
			}
			reply["turn"] = params{"id": "turn"}
			if !browser && strings.Contains(data, "hold") {
				_ = out.Encode(params{"id": msg.ID, "result": reply})
				_ = os.WriteFile(filepath.Join(os.Getenv("CODEX_HOME"), "started"), nil, 0600)
				continue
			}
			answer := `{"feedback":"Разбор","next":"Перечитайте условие","scores":[],"blockers":[],"items":[{"id":"01.01.01.01","note":"Сверьте поля","status":"revise"}]}`
			if browser {
				answer = fixtureTurn(msg.Params)
			} else if strings.Contains(data, "invalid") {
				answer = strings.Replace(answer, `"scores":[]`, `"scores":[100]`, 1)
			}
			// Events deliberately overtake the response. Commentary and other
			// threads must never appear in the final result.
			for _, v := range [][3]string{{"thread", "final_answer", answer}, {"thread", "commentary", "draft"}, {"elsewhere", "final_answer", "wrong"}} {
				send("item/completed", params{"threadId": v[0], "turnId": "turn", "item": params{"type": "agentMessage", "phase": v[1], "text": v[2]}})
			}
			end("completed")
		case "turn/interrupt":
			end("interrupted")
		case "thread/unsubscribe":
		default:
			return 11
		}
		if out.Encode(params{"id": msg.ID, "result": reply}) != nil {
			return 12
		}
	}
}

func TestExternalToolsPreventSubmission(t *testing.T) {
	for _, kind := range []string{"managed", "managed-thread"} {
		t.Run(kind, func(t *testing.T) {
			path, _ := os.Executable()
			r := reviewer{binary: path, home: filepath.Join(t.TempDir(), kind)}
			defer r.close()
			s := submission{ID: "01.01.01.01", Answers: map[string]string{"01.01.01.01": "SELECT 12"}}
			if _, err := r.review(context.Background(), testkit.Catalog(t), s); err != errReview {
				t.Fatal("external tool accepted", err)
			}
		})
	}
}

func TestAppServerLifecycle(t *testing.T) {
	path, _ := os.Executable()
	r := reviewer{binary: path, home: filepath.Join(t.TempDir(), "login")}
	defer r.close()
	ctx := context.Background()
	state, err := r.account(ctx, "")
	if err != nil || state.Status != "login" || len(state.Models) != 2 || state.Models[0].Model != "train" {
		t.Fatal(state, err)
	}
	p := r.app
	state, err = r.account(ctx, "login")
	if err != nil || state.Login == nil || state.Login.UserCode != "EXAMPLE" {
		t.Fatal(state, err)
	}
	state, err = r.account(ctx, "")
	if err != nil || state.Status != "ready" || state.Login != nil {
		t.Fatal(state, err)
	}
	s := submission{ID: "01.01.01.01", Answers: map[string]string{"01.01.01.01": "SELECT 12"}, Model: "advanced", Effort: "low"}
	c := testkit.Catalog(t)
	if _, err := r.review(ctx, c, s); err != errModel {
		t.Fatal("accepted invalid effort", err)
	}
	s.Effort = "high"
	if v, err := r.review(ctx, c, s); err != nil || v.Model != "advanced" || v.Effort != "high" {
		t.Fatal(v, err)
	}
	if state, err = r.account(ctx, "logout"); err != nil || state.Status != "login" || p != r.app {
		t.Fatal(state, err)
	}
	if _, err := r.review(ctx, c, s); err != errLogin {
		t.Fatal("logged-out review", err)
	}
}

func TestInterruptedAndLostTurn(t *testing.T) {
	path, _ := os.Executable()
	r := reviewer{binary: path, home: filepath.Join(t.TempDir(), "ready")}
	defer r.close()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	s := submission{ID: "01.01.01.01", Answers: map[string]string{"01.01.01.01": "SELECT 12 -- hold"}}
	c := testkit.Catalog(t)
	done := make(chan error, 1)
	go func() { _, err := r.review(ctx, c, s); done <- err }()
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
	if _, err := r.review(ctx, c, s); err != errBusy {
		t.Fatal(err)
	}
	cancel()
	if err := <-done; err != context.Canceled {
		t.Fatal(err)
	}
	s.Answers[s.ID] = "SELECT 12 -- disconnect"
	if _, err := r.review(context.Background(), c, s); err != errUnknown || r.app != nil {
		t.Fatal(err)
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
	r := reviewer{binary: findCodex("codex"), home: t.TempDir()}
	defer r.close()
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
	state, err := r.account(context.Background(), "")
	if err != nil || state.Status != "login" {
		t.Fatal(state.Status, err)
	}
	t.Logf("%d visible models before login; volatile=%t", len(state.Models), state.Transient)
	r.close()
	if !privateCodexHome(r.home) {
		t.Fatal("installed CLI changed the isolated profile format")
	}
}
