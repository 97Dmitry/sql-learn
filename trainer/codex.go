package main

import (
	"context"
	"encoding/json"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

type reviewer struct {
	binary string
	home   string
	mu     sync.Mutex
	app    *appServer
}

func (r *reviewer) disconnect() {
	if r.app != nil {
		r.app.close()
		r.app = nil
	}
}

func (r *reviewer) close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.disconnect()
}

// Only a new, explicit request can start another process. Never replay a turn
// after transport failure: it might already have been billed.
func (r *reviewer) connect(ctx context.Context) (*appServer, error) {
	if r.binary == "" {
		return nil, errLogin
	}
	if r.app != nil {
		select {
		case <-r.app.done:
			r.app = nil
		default:
			return r.app, nil
		}
	}
	p, err := openApp(r.binary, r.home)
	if err != nil {
		return nil, err
	}
	if p.initialize(ctx) != nil {
		p.close()
		return nil, errReview
	}
	r.app = p
	return p, nil
}

type effortOption struct {
	Effort      string `json:"reasoningEffort"`
	Description string `json:"description"`
}

type modelOption struct {
	Model         string         `json:"model"`
	Name          string         `json:"displayName"`
	Description   string         `json:"description"`
	Default       bool           `json:"isDefault"`
	Hidden        bool           `json:"hidden,omitempty"`
	DefaultEffort string         `json:"defaultReasoningEffort"`
	Efforts       []effortOption `json:"supportedReasoningEfforts"`
}

type deviceLogin struct {
	loginID  string
	UserCode string `json:"userCode"`
	URL      string `json:"verificationUrl"`
}

type codexState struct {
	Status    string        `json:"status"`
	Models    []modelOption `json:"models"`
	Login     *deviceLogin  `json:"login,omitempty"`
	Transient bool          `json:"transient"`
	Warning   string        `json:"warning,omitempty"`
}

var modelName = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_./:+-]{0,149}$`)
var effortName = regexp.MustCompile(`^[a-z][a-z0-9_-]{0,39}$`)

func filled(s string, max int) bool { return len(s) <= max && strings.TrimSpace(s) != "" }

func validChoice(model, effort string) bool {
	return (model == "" || modelName.MatchString(model)) && (effort == "" || effortName.MatchString(effort))
}

func (p *appServer) models(ctx context.Context) ([]modelOption, error) {
	var models []modelOption
	args := params{"limit": 100, "includeHidden": false}
	ids := map[string]bool{}
	pages := map[string]bool{}
	for len(pages) < 20 {
		var page struct {
			Data []modelOption
			Next string `json:"nextCursor"`
		}
		if err := p.call(ctx, "model/list", args, &page); err != nil {
			return nil, err
		}
		for _, m := range page.Data {
			if m.Hidden || ids[m.Model] || !modelName.MatchString(m.Model) {
				continue
			}
			seen := map[string]bool{}
			opts := make([]effortOption, 0, len(m.Efforts))
			for _, v := range m.Efforts {
				if effortName.MatchString(v.Effort) && !seen[v.Effort] {
					seen[v.Effort] = true
					opts = append(opts, v)
				}
			}
			m.Efforts = opts
			if !seen[m.DefaultEffort] {
				m.DefaultEffort = ""
			}
			if m.Name == "" {
				m.Name = m.Model
			}
			ids[m.Model] = true
			models = append(models, m)
		}
		if page.Next == "" {
			return models, nil
		}
		if pages[page.Next] {
			return nil, errReview
		}
		pages[page.Next] = true
		args["cursor"] = page.Next
	}
	return nil, errReview
}

func resolveChoice(models []modelOption, model, effort string) (string, string, error) {
	if len(models) == 0 {
		return "", "", errModel
	}
	chosen := models[0]
	for _, m := range models {
		if model == m.Model || (model == "" && m.Default) {
			chosen = m
			break
		}
	}
	if model != "" && model != chosen.Model {
		return "", "", errModel
	}
	if effort == "" {
		return chosen.Model, chosen.DefaultEffort, nil
	}
	for _, e := range chosen.Efforts {
		if e.Effort == effort {
			return chosen.Model, effort, nil
		}
	}
	return "", "", errModel
}

func (p *appServer) signedIn(ctx context.Context) (bool, error) {
	var result struct{ Account *struct{ Type string } }
	if err := p.call(ctx, "account/read", params{"refreshToken": false}, &result); err != nil {
		return false, err
	}
	ok := result.Account != nil && result.Account.Type == "chatgpt"
	if p.login != nil && p.login.loginID == p.finished {
		p.login = nil
		if !ok {
			// The notification can overtake the response of a read that
			// started before login completed. Take one fresh snapshot.
			return p.signedIn(ctx)
		}
	}
	if ok {
		p.login = nil
	}
	return ok, nil
}

func (p *appServer) auth(ctx context.Context, action string) error {
	switch action {
	case "login":
		if p.login != nil {
			return nil
		}
		var info struct{ Type, LoginID, UserCode, VerificationURL string }
		p.finished = ""
		if err := p.call(ctx, "account/login/start", params{"type": "chatgptDeviceCode"}, &info); err != nil {
			return err
		}
		u, err := url.Parse(info.VerificationURL)
		if err != nil || u.Scheme != "https" || u.User != nil || (u.Host != "auth.openai.com" && u.Host != "chatgpt.com") ||
			info.Type != "chatgptDeviceCode" || !filled(info.LoginID, 256) || !filled(info.UserCode, 64) {
			return errReview
		}
		p.login = &deviceLogin{loginID: info.LoginID, URL: u.String(), UserCode: info.UserCode}
	case "cancel":
		if p.login != nil {
			if err := p.call(ctx, "account/login/cancel", params{"loginId": p.login.loginID}, nil); err != nil {
				return err
			}
			p.login = nil
		}
	case "logout":
		if err := p.call(ctx, "account/logout", params{}, nil); err != nil {
			return err
		}
		p.login = nil
	}
	return nil
}

func (r *reviewer) account(ctx context.Context, action string) (codexState, error) {
	state := codexState{Status: "unavailable", Models: []modelOption{}, Transient: credentialStore() == "ephemeral"}
	if r.binary == "" {
		state.Status = "missing"
		return state, nil
	}
	if !r.mu.TryLock() {
		return state, errBusy
	}
	defer r.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()
	p, err := r.connect(ctx)
	if err != nil {
		if err == errCodexHome {
			state.Warning = err.Error()
		}
		return state, nil
	}
	if err := p.auth(ctx, action); err != nil {
		if err != errRPC {
			r.disconnect()
		}
		return state, errLoginAction
	}
	ready, err := p.signedIn(ctx)
	if err != nil {
		if err != errRPC {
			r.disconnect()
		}
		return state, nil
	}
	state.Status = "login"
	if ready {
		state.Status = "ready"
	}
	state.Login = p.login
	if p.login == nil {
		models, err := p.models(ctx)
		if err != nil {
			if err != errRPC {
				r.disconnect()
				state.Status = "unavailable"
			}
		} else if len(models) > 0 {
			state.Models = models
		}
	}
	return state, nil
}

type turnEvent struct {
	ThreadID string `json:"threadId"`
	TurnID   string `json:"turnId"`
	Item     struct{ Type, Phase, Text string }
	Turn     struct{ ID, Status string }
}

func (p *appServer) waitTurn(ctx context.Context, thread, turn string) (string, string, error) {
	var answer string
	for {
		var f rpcFrame
		if len(p.early) > 0 {
			f, p.early = p.early[0], p.early[1:]
		} else {
			var err error
			if f, err = p.receive(ctx); err != nil {
				return "", "", err
			}
		}
		var event turnEvent
		if json.Unmarshal(f.Params, &event) != nil || event.ThreadID != thread {
			continue
		}
		switch f.Method {
		case "item/completed":
			if event.TurnID == turn && event.Item.Type == "agentMessage" && (event.Item.Phase == "final_answer" || event.Item.Phase == "") {
				answer = event.Item.Text
			}
		case "turn/completed":
			if event.Turn.ID == turn {
				return answer, event.Turn.Status, nil
			}
		}
	}
}

type assignment struct {
	role, instructions string
	schema, payload    []byte
}

func (p *appServer) turn(ctx context.Context, model, effort string, job assignment) (string, error) {
	p.early = nil
	start := params{"ephemeral": true, "baseInstructions": job.role, "developerInstructions": job.instructions,
		"cwd": p.work, "approvalPolicy": "never", "sandbox": "read-only", "modelProvider": "openai", "model": model}
	if effort != "" {
		start["config"] = params{"model_reasoning_effort": effort}
	}
	var thread struct {
		Thread struct{ ID string }
		Model  string
	}
	if err := p.call(ctx, "thread/start", start, &thread); err != nil || thread.Thread.ID == "" {
		return "", errReview
	}
	id := thread.Thread.ID
	defer func() {
		c, done := context.WithTimeout(context.Background(), 2*time.Second)
		defer done()
		if p.call(c, "thread/unsubscribe", params{"threadId": id}, nil) != nil {
			p.kill()
		}
		p.early = nil
	}()
	if thread.Model != "" && thread.Model != model {
		return "", errModel
	}
	if err := p.checkTools(ctx, id); err != nil {
		return "", errReview
	}
	args := params{"threadId": id, "model": model, "input": []params{{"type": "text", "text": string(job.payload)}},
		"outputSchema": json.RawMessage(job.schema)}
	if effort != "" {
		args["effort"] = effort
	}
	var active struct{ Turn struct{ ID string } }
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if err := p.call(ctx, "turn/start", args, &active); err != nil || active.Turn.ID == "" {
		if err == errRPC {
			return "", errReview
		}
		p.kill()
		return "", errUnknown
	}
	answer, status, err := p.waitTurn(ctx, id, active.Turn.ID)
	if err != nil {
		if ctx.Err() != nil {
			stop, done := context.WithTimeout(context.Background(), 3*time.Second)
			defer done()
			if p.call(stop, "turn/interrupt", params{"threadId": id, "turnId": active.Turn.ID}, nil) == nil {
				_, state, e := p.waitTurn(stop, id, active.Turn.ID)
				if e == nil && state == "interrupted" {
					return "", ctx.Err()
				}
			}
		}
		p.kill()
		return "", errUnknown
	}
	if status != "completed" {
		return "", errReview
	}
	return answer, nil
}
