package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os/exec"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgproto3"
)

// The official Debian postgres image provides bash. This fixed byte transport
// lives inside the network-isolated container. SQL travels ONLY in PostgreSQL
// protocol messages on stdin. No psql interpolation or host listener.
const labBridge = `set -e
exec 3<>/dev/tcp/127.0.0.1/5432
exec 4<&0
cat <&4 >&3 & tx=$!
cat <&3 & rx=$!
wait -n "$tx" "$rx" || :
kill "$tx" "$rx" 2>/dev/null || :
wait || :`

type labSession struct {
	slot, generation string
	client           *pgproto3.Frontend
	cmd              *exec.Cmd
	input            io.WriteCloser
	cancel           context.CancelFunc
	once             sync.Once
	pid              uint32
	busy             bool
	idle             *time.Timer
}

type labQuery struct {
	Generation string `json:"generation"`
	Slot       string `json:"slot"`
	Session    string `json:"session"`
	SQL        string `json:"sql"`
	Admin      bool   `json:"admin"`
}

func (q labQuery) valid() bool {
	if !labToken.MatchString(q.Generation) || (q.Session != "" && !labToken.MatchString(q.Session)) ||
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

func (s *labSession) close() {
	s.once.Do(func() {
		s.input.Close()
		s.cancel()
		_ = s.cmd.Wait()
	})
}

func (l *laboratory) closeAll() {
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

func (l *laboratory) discard(ticket string, session *labSession) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if current := l.sessions[ticket]; current != nil && !current.busy && (session == nil || current == session) {
		if current.idle != nil {
			current.idle.Stop()
		}
		delete(l.sessions, ticket)
		current.close()
	}
}

func (l *laboratory) disconnect(w http.ResponseWriter, r *http.Request) {
	var close struct {
		Sessions []string `json:"sessions"`
	}
	if decode(http.MaxBytesReader(w, r.Body, 1024), &close) != nil || len(close.Sessions) > 4 {
		problem(w, 400, "Проверь список сеансов.")
		return
	}
	for _, key := range close.Sessions {
		l.discard(key, nil)
	}
	reply(w, 200, true)
}

var errSessionLost = errors.New("Соединение с лабораторией закрыто. Результат последней команды может быть неизвестен. Проверь состояние базы перед повтором.")

func (s *labSession) connect(ctx context.Context, d dockerCLI, container string) error {
	processCtx, cancel := context.WithCancel(context.Background())
	s.cancel = cancel
	s.cmd = d.command(processCtx, "exec", "-i", "--user", "postgres", container, "/bin/bash", "--noprofile", "--norc", "-c", labBridge)
	input, err := s.cmd.StdinPipe()
	if err != nil {
		cancel()
		return err
	}
	output, err := s.cmd.StdoutPipe()
	if err != nil {
		cancel()
		input.Close()
		return err
	}
	s.input = input
	if err = s.cmd.Start(); err != nil {
		cancel()
		input.Close()
		output.Close()
		return err
	}
	stop := context.AfterFunc(ctx, cancel)
	defer stop()
	s.client = pgproto3.NewFrontend(output, input)
	s.client.SetMaxBodyLen(8 << 20)
	role := "sql_student"
	if s.slot == "admin" {
		role = "sql_admin"
	}
	params := map[string]string{
		"database": "sql_learn", "user": role, "application_name": "course-" + s.slot,
		"client_encoding": "UTF8", "TimeZone": "UTC", "search_path": "pg_catalog,academy",
		"statement_timeout": "60s", "lock_timeout": "8s", "idle_in_transaction_session_timeout": "180s",
		"idle_session_timeout": "15min", "client_connection_check_interval": "2s",
	}
	if s.slot == "observer" {
		params["default_transaction_read_only"] = "on"
	}
	s.client.Send(&pgproto3.StartupMessage{ProtocolVersion: pgproto3.ProtocolVersion30, Parameters: params})
	if err = s.client.Flush(); err != nil {
		return err
	}
	for {
		msg, err := s.client.Receive()
		if err != nil {
			return err
		}
		switch m := msg.(type) {
		case *pgproto3.BackendKeyData:
			s.pid = m.ProcessID
		case *pgproto3.ReadyForQuery:
			if s.pid == 0 {
				return errOwner
			}
			// Check only the role on the newly opened connection. Never run
			// hidden queries in the student's transactions or replay their work.
			a, err := s.run(`SELECT current_user::text, rolsuper FROM pg_catalog.pg_roles WHERE rolname=current_user`)
			if err != nil || a.Error != nil || len(a.Grids) != 1 || len(a.Grids[0].Rows) != 1 {
				return errOwner
			}
			row := a.Grids[0].Rows[0]
			if len(row) != 2 || row[0] != role || row[1] != map[bool]string{true: "t", false: "f"}[s.slot == "admin"] {
				return errOwner
			}
			return nil
		case *pgproto3.AuthenticationOk, *pgproto3.ParameterStatus, *pgproto3.NoticeResponse:
		default:
			return errOwner
		}
	}
}

type labColumn struct {
	Name string `json:"name"`
	Type string `json:"type"`
}
type labGrid struct {
	Columns []labColumn `json:"columns"`
	Rows    [][]any     `json:"rows"`
	Count   int         `json:"count"`
	Clipped bool        `json:"clipped"`
	Command string      `json:"command"`
}
type labAnswer struct {
	Session     string    `json:"session"`
	PID         uint32    `json:"pid"`
	Transaction string    `json:"transaction"`
	Elapsed     int64     `json:"elapsed"`
	Grids       []labGrid `json:"grids"`
	Notices     []string  `json:"notices"`
	Error       params    `json:"error,omitempty"`
}

var labTypes = map[uint32]string{
	16: "boolean", 17: "bytea", 20: "bigint", 21: "smallint", 23: "integer", 25: "text", 26: "oid", 114: "json",
	700: "real", 701: "double precision", 869: "inet", 1007: "integer[]", 1009: "text[]", 1016: "bigint[]",
	1042: "character", 1043: "varchar", 1082: "date", 1083: "time", 1114: "timestamp", 1184: "timestamptz",
	1186: "interval", 1700: "numeric", 2950: "uuid", 3802: "jsonb",
}

func boundedText(value string, n int) string {
	if len(value) <= n {
		return value
	}
	for n > 0 && !utf8.RuneStart(value[n]) {
		n--
	}
	return value[:n] + "…"
}

func (a *labAnswer) notice(value string) {
	if len(a.Notices) < 20 {
		a.Notices = append(a.Notices, boundedText(value, 1024))
	}
}

// Drain the complete server response to ReadyForQuery. Capping the display
// must not inject a LIMIT, stop later statements or lose the transaction.
func (s *labSession) run(sql string) (a labAnswer, err error) {
	start := time.Now()
	a.Grids = []labGrid{}
	a.Notices = []string{}
	s.client.SendQuery(&pgproto3.Query{String: sql})
	if err = s.client.Flush(); err != nil {
		return a, err
	}
	budget := 1_000_000
	grid := labGrid{Columns: []labColumn{}, Rows: [][]any{}}
	for {
		msg, err := s.client.Receive()
		if err != nil {
			return a, err
		}
		switch m := msg.(type) {
		case *pgproto3.RowDescription:
			for _, f := range m.Fields {
				name := labTypes[f.DataTypeOID]
				if name == "" {
					name = fmt.Sprintf("oid %d", f.DataTypeOID)
				}
				grid.Columns = append(grid.Columns, labColumn{string(f.Name), name})
			}
		case *pgproto3.DataRow:
			grid.Count++
			if budget <= 0 || len(grid.Rows) >= 500 {
				grid.Clipped = true
				continue
			}
			row := make([]any, len(m.Values))
			for i, val := range m.Values {
				budget -= 8
				if val == nil {
					continue
				}
				n := max(0, min(budget, 16384))
				if len(val) > n {
					grid.Clipped = true
				}
				row[i] = boundedText(string(val), n)
				budget -= min(n, len(val))
			}
			grid.Rows = append(grid.Rows, row)
		case *pgproto3.CommandComplete:
			grid.Command = string(m.CommandTag)
			if len(grid.Columns) == 0 {
				parts := strings.Fields(grid.Command)
				if len(parts) > 1 {
					grid.Count, _ = strconv.Atoi(parts[len(parts)-1])
				}
			}
			if len(a.Grids) == 30 {
				a.Grids = a.Grids[1:]
				a.notice("Показаны последние 30 команд.")
			}
			a.Grids = append(a.Grids, grid)
			grid = labGrid{Columns: []labColumn{}, Rows: [][]any{}}
		case *pgproto3.ErrorResponse:
			a.Error = params{"message": boundedText(m.Message, 2000), "code": m.Code, "position": m.Position,
				"detail": boundedText(m.Detail, 2000), "hint": boundedText(m.Hint, 1000)}
		case *pgproto3.NoticeResponse:
			a.notice(m.Message)
		case *pgproto3.NotificationResponse:
			a.notice(m.Channel + ": " + m.Payload)
		case *pgproto3.CopyInResponse:
			s.client.Send(&pgproto3.CopyFail{Message: "Для потока COPY FROM STDIN используй psql."})
			if err = s.client.Flush(); err != nil {
				return a, err
			}
		case *pgproto3.CopyOutResponse:
			a.notice("Для получения потока COPY TO STDOUT используй psql.")
		case *pgproto3.CopyBothResponse:
			return a, errSessionLost
		case *pgproto3.ReadyForQuery:
			a.Elapsed = time.Since(start).Milliseconds()
			a.PID = s.pid
			a.Transaction = string(m.TxStatus)
			return a, nil
		}
	}
}

func (l *laboratory) acquire(ctx context.Context, q labQuery) (string, *labSession, error) {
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
	s := &labSession{slot: q.Slot, generation: q.Generation, busy: true}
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

func (l *laboratory) execute(ctx context.Context, q labQuery) (labAnswer, error) {
	if !l.control.TryRLock() {
		return labAnswer{}, errors.New("Дождись завершения операции Docker.")
	}
	defer l.control.RUnlock()
	key, s, err := l.acquire(ctx, q)
	if err != nil {
		return labAnswer{}, err
	}
	stop := context.AfterFunc(ctx, s.cancel)
	answer, err := s.run(q.SQL)
	ok := stop() && err == nil && ctx.Err() == nil
	l.mu.Lock()
	defer l.mu.Unlock()
	if !ok || l.sessions[key] != s {
		delete(l.sessions, key)
		s.close()
		return labAnswer{}, errSessionLost
	}
	answer.Session = key
	s.busy = false
	s.idle = time.AfterFunc(15*time.Minute, func() { l.discard(key, s) })
	return answer, nil
}

func (l *laboratory) query(w http.ResponseWriter, r *http.Request) {
	var q labQuery
	if decode(http.MaxBytesReader(w, r.Body, 512<<10), &q) != nil || !q.valid() {
		problem(w, 400, "Проверь сеанс, подтверждение прав и текст SQL (до 64 КиБ).")
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 75*time.Second)
	defer cancel()
	a, err := l.execute(ctx, q)
	if err != nil {
		problem(w, 409, err.Error())
		return
	}
	reply(w, 200, a)
}
