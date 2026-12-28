package codex

import (
	"context"
	"encoding/json"

	"sqllearn/trainer/internal/buildinfo"
)

func (p *appServer) initialize(ctx context.Context) error {
	if err := p.call(ctx, "initialize", params{
		"clientInfo":   params{"name": "sql_learn", "title": "SQL Learn", "version": buildinfo.Version},
		"capabilities": params{"experimentalApi": true},
	}, nil); err != nil {
		return err
	}
	if err := p.send(ctx, params{"method": "initialized", "params": params{}}); err != nil {
		return err
	}
	if err := p.checkTools(ctx, ""); err != nil {
		return err
	}
	var installed struct {
		Marketplaces []struct{ Plugins []json.RawMessage }
	}
	if err := p.call(ctx, "plugin/installed", params{}, &installed); err != nil {
		return err
	}
	for _, source := range installed.Marketplaces {
		if len(source.Plugins) != 0 {
			return ErrUnavailable
		}
	}
	// Bundled skills can be present even in a fresh CODEX_HOME. The setting is
	// scoped to SQL Learn; a second read verifies that it actually took effect.
	for pass := 0; pass < 2; pass++ {
		var list struct {
			Data []struct {
				Skills []struct {
					Enabled bool
					Path    string
				}
				Errors []json.RawMessage
			}
		}
		if err := p.call(ctx, "skills/list", params{"cwds": []string{p.work}, "forceReload": true}, &list); err != nil {
			return err
		}
		if len(list.Data) != 1 || len(list.Data[0].Errors) > 0 {
			return ErrUnavailable
		}
		changed := false
		for _, s := range list.Data[0].Skills {
			if !s.Enabled {
				continue
			}
			if pass > 0 || s.Path == "" {
				return ErrUnavailable
			}
			if err := p.call(ctx, "skills/config/write", params{"path": s.Path, "enabled": false}, nil); err != nil {
				return err
			}
			changed = true
		}
		if !changed {
			return nil
		}
	}
	return ErrUnavailable
}

// A managed machine configuration can enable tools independently of the CLI
// profile. Require an empty MCP inventory again for the actual review thread.
func (p *appServer) checkTools(ctx context.Context, thread string) error {
	args := params{"limit": 1}
	if thread != "" {
		args["threadId"] = thread
	}
	var result struct {
		Data []json.RawMessage
		Next string `json:"nextCursor"`
	}
	if err := p.call(ctx, "mcpServerStatus/list", args, &result); err != nil {
		return err
	}
	if result.Data == nil || len(result.Data) != 0 || result.Next != "" {
		return ErrUnavailable
	}
	return nil
}
