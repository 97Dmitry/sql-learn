package codex

import (
	"bufio"
	"context"
	"encoding/json"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"time"

	"sqllearn/trainer/internal/platform"
)

// One app-server per local profile. Only the owner of Client.mu makes
// requests. The reader stays live between requests (including device login).
type appServer struct {
	work     string
	stdin    io.WriteCloser
	inbox    chan rpcFrame
	done     chan struct{}
	kill     context.CancelFunc
	seq      int
	early    []rpcFrame
	login    *DeviceLogin
	finished string
}

func openApp(binary, home string) (*appServer, error) {
	if !privateCodexHome(home) {
		return nil, ErrHome
	}
	root, err := os.MkdirTemp("", "sql-learn-codex-*")
	if err != nil {
		return nil, ErrUnavailable
	}
	lifetime, cancel := context.WithCancel(context.Background())
	p := &appServer{work: filepath.Join(root, "empty"), kill: cancel,
		inbox: make(chan rpcFrame, 64), done: make(chan struct{})}
	cmd := exec.CommandContext(lifetime, binary, appArgs(root)...)
	cmd.Dir = p.work
	cmd.Env = appEnv(home, root)
	cmd.WaitDelay = 2 * time.Second
	platform.Isolate(cmd)
	var out io.ReadCloser
	if err = os.Mkdir(p.work, 0700); err == nil {
		p.stdin, err = cmd.StdinPipe()
	}
	if err == nil {
		out, err = cmd.StdoutPipe()
	}
	if err == nil {
		err = cmd.Start()
	}
	if err != nil {
		cancel()
		if p.stdin != nil {
			_ = p.stdin.Close()
		}
		if out != nil {
			_ = out.Close()
		}
		_ = os.RemoveAll(root)
		return nil, ErrUnavailable
	}
	// stderr and raw frames may contain sensitive data. Never forward or log them.
	go func() {
		defer close(p.done)
		defer os.RemoveAll(root)
		defer cmd.Wait()
		defer cancel()
		defer close(p.inbox)
		in := bufio.NewScanner(out)
		in.Buffer(make([]byte, 64<<10), 8<<20)
		for in.Scan() {
			var f rpcFrame
			if json.Unmarshal(in.Bytes(), &f) != nil {
				return
			}
			if f.ID == nil && f.Method != "item/completed" && f.Method != "turn/completed" &&
				f.Method != "account/login/completed" {
				continue
			}
			select {
			case p.inbox <- f:
			case <-lifetime.Done():
				return
			default:
				return // never allow an unbounded backlog
			}
		}
	}()
	return p, nil
}

func (p *appServer) close() {
	p.kill()
	_ = p.stdin.Close()
	select {
	case <-p.done:
	case <-time.After(3 * time.Second):
	}
}
