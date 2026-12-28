package lab

import (
	"context"
	"errors"
	"io"
	"os/exec"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgproto3"
)

// The official Debian postgres image provides bash. This fixed byte transport
// lives inside the network-isolated container. SQL travels ONLY in PostgreSQL
// protocol messages on stdin. No psql interpolation or host listener.
const bridgeScript = `set -e
exec 3<>/dev/tcp/127.0.0.1/5432
exec 4<&0
cat <&4 >&3 & tx=$!
cat <&3 & rx=$!
wait -n "$tx" "$rx" || :
kill "$tx" "$rx" 2>/dev/null || :
wait || :`

type session struct {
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

func (s *session) close() {
	s.once.Do(func() {
		s.input.Close()
		s.cancel()
		_ = s.cmd.Wait()
	})
}

var errSessionLost = errors.New("Соединение с лабораторией закрыто. Результат последней команды может быть неизвестен. Проверь состояние базы перед повтором.")

func (s *session) connect(ctx context.Context, d dockerCLI, container string) error {
	processCtx, cancel := context.WithCancel(context.Background())
	s.cancel = cancel
	s.cmd = d.command(processCtx, "exec", "-i", "--user", "postgres", container, "/bin/bash", "--noprofile", "--norc", "-c", bridgeScript)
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
