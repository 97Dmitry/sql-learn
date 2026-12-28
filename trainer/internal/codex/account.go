package codex

import (
	"context"
	"net/url"
	"strings"
	"time"

	"sqllearn/trainer/internal/llm"
)

type DeviceLogin struct {
	loginID  string
	UserCode string `json:"userCode"`
	URL      string `json:"verificationUrl"`
}

type State struct {
	Status    string       `json:"status"`
	Models    []llm.Model  `json:"models"`
	Login     *DeviceLogin `json:"login,omitempty"`
	Transient bool         `json:"transient"`
	Warning   string       `json:"warning,omitempty"`
}

func filled(s string, max int) bool { return len(s) <= max && strings.TrimSpace(s) != "" }

func (p *appServer) models(ctx context.Context) ([]llm.Model, error) {
	var models []llm.Model
	args := params{"limit": 100, "includeHidden": false}

	pages := map[string]bool{}
	for len(pages) < 20 {
		var page struct {
			Data []llm.Model
			Next string `json:"nextCursor"`
		}
		if err := p.call(ctx, "model/list", args, &page); err != nil {
			return nil, err
		}

		models = append(models, page.Data...)
		if page.Next == "" {
			return llm.Available(models), nil
		}
		if pages[page.Next] {
			return nil, ErrUnavailable
		}
		pages[page.Next] = true
		args["cursor"] = page.Next
	}
	return nil, ErrUnavailable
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
			return ErrUnavailable
		}
		p.login = &DeviceLogin{loginID: info.LoginID, URL: u.String(), UserCode: info.UserCode}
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

// Account reads the current state or performs a device-login action.
// An empty action is a status refresh; account identifiers never leave the client.
func (r *Client) Account(ctx context.Context, action string) (State, error) {
	state := State{Status: "unavailable", Models: []llm.Model{}, Transient: credentialStore() == "ephemeral"}
	if r.binary == "" {
		state.Status = "missing"
		return state, nil
	}
	if !r.mu.TryLock() {
		return state, ErrBusy
	}
	defer r.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()
	p, err := r.connect(ctx)
	if err != nil {
		if err == ErrHome {
			state.Warning = err.Error()
		}
		return state, nil
	}
	if err := p.auth(ctx, action); err != nil {
		if err != errRPC {
			r.disconnect()
		}
		return state, ErrLoginAction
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
