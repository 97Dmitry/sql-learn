package lab

import (
	"context"
	"errors"
	"strings"
	"time"
)

// Query binds a command to a cluster generation and, after the first
// request, to an existing connection. Admin consent is per request.
type Query struct {
	Generation string `json:"generation"`
	Slot       string `json:"slot"`
	Session    string `json:"session"`
	SQL        string `json:"sql"`
	Admin      bool   `json:"admin"`
}

var ErrInvalidQuery = errors.New("Проверь сеанс, подтверждение прав и текст SQL (до 64 КиБ).")

func (q Query) valid() bool {
	if !tokenPattern.MatchString(q.Generation) || (q.Session != "" && !tokenPattern.MatchString(q.Session)) ||
		len(q.SQL) > 64<<10 || strings.TrimSpace(q.SQL) == "" || strings.ContainsRune(q.SQL, 0) {
		return false
	}
	switch q.Slot {
	case "A", "B", "observer":
		return !q.Admin
	case "admin":
		return q.Admin
	}
	return false
}

// CloseSessions releases connections without stopping PostgreSQL or deleting data.
func (l *Manager) CloseSessions() {
	l.mu.Lock()
	defer l.mu.Unlock()
	for key, s := range l.sessions {
		if s.idle != nil {
			s.idle.Stop()
		}
		// During shutdown a handler may still be reading from the pipe.
		s.cancel()
		if !s.busy {
			s.close()
		}
		delete(l.sessions, key)
	}
}

// Disconnect closes an idle session. A stale ticket is a no-op.
func (l *Manager) Disconnect(ticket string) {
	l.discard(ticket, nil)
}

func (l *Manager) discard(ticket string, expected *session) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if current := l.sessions[ticket]; current != nil && !current.busy && (expected == nil || current == expected) {
		if current.idle != nil {
			current.idle.Stop()
		}
		delete(l.sessions, ticket)
		current.close()
	}
}

func (l *Manager) acquire(ctx context.Context, q Query) (string, *session, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if q.Session != "" {
		s := l.sessions[q.Session]
		if s == nil || s.busy || s.generation != q.Generation || s.slot != q.Slot {
			return "", nil, errSessionLost
		}
		s.busy = true
		s.idle.Stop()
		return q.Session, s, nil
	}
	if len(l.sessions) >= 12 {
		return "", nil, errors.New("Открыто 12 соединений. Закрой неиспользуемые сеансы.")
	}
	state, err := l.journal()
	if err != nil || state.Current == nil || state.Current.ID != q.Generation {
		return "", nil, errOwner
	}
	d, _, err := state.docker(ctx)
	if err != nil {
		return "", nil, err
	}
	c, _, err := d.inspect(ctx, *state.Current)
	if err != nil {
		return "", nil, err
	}
	if !c.State.Running {
		return "", nil, errors.New("Сначала запусти лабораторию.")
	}
	s := &session{slot: q.Slot, generation: q.Generation, busy: true}
	if err = s.connect(ctx, d, c.ID); err != nil {
		if s.cmd.Process != nil {
			s.close()
		}
		return "", nil, errors.New("Не удалось открыть сеанс PostgreSQL. Проверь состояние лаборатории, роли и локальную аутентификацию.")
	}
	key := randomToken()
	l.sessions[key] = s
	return key, s, nil
}

// Execute sends SQL once. If the connection is lost, the caller must verify
// the outcome before deciding whether to run the command again.
func (l *Manager) Execute(ctx context.Context, q Query) (Answer, error) {
	if !q.valid() {
		return Answer{}, ErrInvalidQuery
	}
	if !l.control.TryRLock() {
		return Answer{}, errors.New("Дождись завершения операции Docker.")
	}
	defer l.control.RUnlock()
	key, s, err := l.acquire(ctx, q)
	if err != nil {
		return Answer{}, err
	}
	stop := context.AfterFunc(ctx, s.cancel)
	answer, err := s.run(q.SQL)
	ok := stop() && err == nil && ctx.Err() == nil
	l.mu.Lock()
	defer l.mu.Unlock()
	if !ok || l.sessions[key] != s {
		delete(l.sessions, key)
		s.close()
		return Answer{}, errSessionLost
	}
	answer.Session = key
	s.busy = false
	s.idle = time.AfterFunc(15*time.Minute, func() { l.discard(key, s) })
	return answer, nil
}
