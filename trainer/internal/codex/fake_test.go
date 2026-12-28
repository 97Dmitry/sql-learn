package codex

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"sqllearn/trainer/internal/testkit"
)

// The test binary acts as a deterministic CLI fixture, never contacting a provider.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == "app-server" {
		args := strings.Join(os.Args[1:], " ")
		for _, flag := range []string{"--stdio", "--disable shell_tool", "--disable multi_agent_v2", "--disable hooks", "--disable plugins", `web_search="disabled"`, "project_doc_max_bytes=0"} {
			if !strings.Contains(args, flag) {
				os.Exit(3)
			}
		}
		if strings.Contains(args, "SELECT") || os.Getenv("OPENAI_API_KEY") != "" {
			os.Exit(4)
		}
		os.Exit(fakeCodex())
	}
	os.Exit(m.Run())
}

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
			if kind == "other-model" {
				reply["model"] = "different"
			}
		case "turn/start":
			// Count receipts outside the process, so reconnecting and replaying a
			// turn is observable even if the first process exits before its reply.
			if !browser {
				path := filepath.Join(os.Getenv("CODEX_HOME"), "turns")
				previous, _ := os.ReadFile(path)
				if err := os.WriteFile(path, append(previous, 'x'), 0600); err != nil {
					return 13
				}
			}
			if (!browser && !strings.Contains(data, "sentinel")) || (browser && !strings.Contains(data, "products")) ||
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
			answer := `{"ok":true}`
			if browser {
				answer = testkit.BrowserTurn(msg.Params)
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
