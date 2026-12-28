// Package codex owns the isolated Codex app-server process and its stdio protocol.
package codex

import (
	"context"
	"errors"
	"sync"
	"time"

	"sqllearn/trainer/internal/llm"
)

var (
	ErrBusy        = errors.New("Codex занят. Дождись завершения предыдущего запроса")
	ErrLogin       = errors.New("для проверки нужен Codex CLI и вход в настройках SQL Learn")
	ErrHome        = errors.New("Не удалось открыть отдельный каталог codex-home. Проверь права записи и отсутствие сторонних настроек и ссылок. Можно запустить SQL Learn с -data в новой локальной папке и импортировать прогресс")
	ErrLoginAction = errors.New("Codex не подтвердил действие. Проверь подключение, версию CLI и доступность входа по коду")
	ErrUnknown     = errors.New("потеряна связь после отправки. Результат неизвестен, повторной отправки не было")
	ErrUnavailable = errors.New("Codex не завершил проверку. Проверьте версию CLI, доступ к сети и лимиты аккаунта")
)

// Client serializes account changes and generations over one subprocess.
// A concurrent user action fails fast instead of waiting behind a long turn.
type Client struct {
	binary string
	home   string
	mu     sync.Mutex
	app    *appServer
}

// New resolves a native executable without starting an account or a turn.
// The app-server is started only on an explicit request from the user.
func New(binary, home string) *Client {
	return &Client{binary: executable(binary), home: home}
}

func (r *Client) disconnect() {
	if r.app != nil {
		r.app.close()
		r.app = nil
	}
}

// Close stops the app-server after the current operation finishes.
func (r *Client) Close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.disconnect()
}

// Only a new, explicit request can start another process. Never replay a turn
// after transport failure: it might already have been billed.
func (r *Client) connect(ctx context.Context) (*appServer, error) {
	if r.binary == "" {
		return nil, ErrLogin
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
		return nil, ErrUnavailable
	}
	r.app = p
	return p, nil
}

// Generate sends at most one turn. ErrUnknown requires a user decision to retry.
func (r *Client) Generate(ctx context.Context, job llm.Request) (llm.Result, error) {
	if !r.mu.TryLock() {
		return llm.Result{}, ErrBusy
	}
	defer r.mu.Unlock()
	ctx, cancel := context.WithTimeout(ctx, 5*time.Minute)
	defer cancel()
	app, err := r.connect(ctx)
	if err != nil {
		return llm.Result{}, err
	}
	ok, err := app.signedIn(ctx)
	if err != nil {
		r.disconnect()
		return llm.Result{}, ErrUnavailable
	}
	if !ok {
		return llm.Result{}, ErrLogin
	}
	models, err := app.models(ctx)
	if err != nil {
		r.disconnect()
		return llm.Result{}, ErrUnavailable
	}
	job.Model, job.Effort, err = llm.Resolve(models, job.Model, job.Effort)
	if err != nil {
		return llm.Result{}, err
	}
	text, err := app.turn(ctx, job)
	if err == ErrUnknown || err == ErrUnavailable {
		r.disconnect()
	}
	return llm.Result{Text: text, Model: job.Model, Effort: job.Effort}, err
}
