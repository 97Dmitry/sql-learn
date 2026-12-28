package codex

import (
	"context"
	"encoding/json"
	"errors"
	"strconv"
	"time"
)

type rpcFrame struct {
	ID     json.RawMessage `json:"id"`
	Method string          `json:"method"`
	Params json.RawMessage `json:"params"`
	Result json.RawMessage `json:"result"`
	Error  json.RawMessage `json:"error"`
}

type params = map[string]any

func (p *appServer) send(ctx context.Context, data params) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	written := make(chan error, 1)
	// A stopped child may leave stdin full. No other write starts if this fails.
	go func() { written <- json.NewEncoder(p.stdin).Encode(data) }()
	select {
	case err := <-written:
		if err == nil {
			return nil
		}
	case <-ctx.Done():
	case <-time.After(5 * time.Second):
	}
	p.kill()
	return errLost
}

var (
	errRPC  = errors.New("app-server rejected RPC")
	errLost = errors.New("app-server disconnected")
)

func (p *appServer) receive(ctx context.Context) (rpcFrame, error) {
	for {
		select {
		case <-ctx.Done():
			return rpcFrame{}, ctx.Err()
		case f, ok := <-p.inbox:
			if !ok {
				return rpcFrame{}, errLost
			}
			if f.Method != "" && f.ID != nil {
				// Refuse every server-initiated request, including approvals.
				if err := p.send(ctx, params{"id": f.ID, "error": params{"code": -32601, "message": "Unavailable"}}); err != nil {
					return rpcFrame{}, err
				}
				continue
			}
			if f.Method == "account/login/completed" {
				var event struct {
					LoginID string `json:"loginId"`
				}
				if json.Unmarshal(f.Params, &event) == nil {
					p.finished = event.LoginID
				}
				continue
			}
			return f, nil
		}
	}
}

func (p *appServer) call(ctx context.Context, method string, body params, dst any) error {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	p.seq++
	if err := p.send(ctx, params{"id": p.seq, "method": method, "params": body}); err != nil {
		return err
	}
	for {
		f, err := p.receive(ctx)
		if err != nil {
			return err
		}
		if f.Method != "" {
			// Fast turns and interrupts may finish before the RPC reply.
			if method == "turn/start" || method == "turn/interrupt" {
				if len(p.early) >= 128 {
					return errLost
				}
				p.early = append(p.early, f)
			}
			continue
		}
		if string(f.ID) != strconv.Itoa(p.seq) {
			return errLost
		}
		if len(f.Error) > 0 && string(f.Error) != "null" {
			return errRPC
		}
		if len(f.Result) == 0 || (dst != nil && json.Unmarshal(f.Result, dst) != nil) {
			return errLost
		}
		return nil
	}
}
