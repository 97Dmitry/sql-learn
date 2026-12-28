package codex

import (
	"context"
	"encoding/json"
	"time"

	"sqllearn/trainer/internal/llm"
)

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

// Do not send the payload until the thread confirms the model and we have
// checked the tool inventory of this particular thread.
func (p *appServer) turn(ctx context.Context, job llm.Request) (string, error) {
	p.early = nil
	start := params{
		"ephemeral": true, "cwd": p.work, "approvalPolicy": "never", "sandbox": "read-only",
		"modelProvider": "openai", "model": job.Model,
		"baseInstructions": job.Role, "developerInstructions": job.Instructions,
	}
	if job.Effort != "" {
		start["config"] = params{"model_reasoning_effort": job.Effort}
	}
	var thread struct {
		Thread struct{ ID string }
		Model  string
	}
	if err := p.call(ctx, "thread/start", start, &thread); err != nil || thread.Thread.ID == "" {
		return "", ErrUnavailable
	}
	id := thread.Thread.ID
	defer p.unsubscribe(id)
	if thread.Model != "" && thread.Model != job.Model {
		return "", llm.ErrSelection
	}
	if err := p.checkTools(ctx, id); err != nil {
		return "", ErrUnavailable
	}
	return p.submit(ctx, id, job)
}

func (p *appServer) unsubscribe(id string) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	if p.call(ctx, "thread/unsubscribe", params{"threadId": id}, nil) != nil {
		p.kill()
	}
	p.early = nil
}

// From turn/start onward, losing contact does not prove that the request
// failed. Only a confirmed interruption is safe to report as cancelled.
func (p *appServer) submit(ctx context.Context, id string, job llm.Request) (string, error) {
	args := params{
		"threadId": id, "model": job.Model,
		"input":        []params{{"type": "text", "text": string(job.Payload)}},
		"outputSchema": json.RawMessage(job.Schema),
	}
	if job.Effort != "" {
		args["effort"] = job.Effort
	}
	var active struct{ Turn struct{ ID string } }
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	if err := p.call(ctx, "turn/start", args, &active); err != nil || active.Turn.ID == "" {
		if err == errRPC {
			return "", ErrUnavailable
		}
		p.kill()
		return "", ErrUnknown
	}
	answer, status, err := p.waitTurn(ctx, id, active.Turn.ID)
	if err != nil {
		if ctx.Err() != nil && p.interrupt(id, active.Turn.ID) {
			return "", ctx.Err()
		}
		p.kill()
		return "", ErrUnknown
	}
	if status != "completed" {
		return "", ErrUnavailable
	}
	return answer, nil
}

func (p *appServer) interrupt(thread, turn string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if p.call(ctx, "turn/interrupt", params{"threadId": thread, "turnId": turn}, nil) != nil {
		return false
	}
	_, state, err := p.waitTurn(ctx, thread, turn)
	return err == nil && state == "interrupted"
}
