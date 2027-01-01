package lab

import (
	"fmt"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgproto3"
)

type Column struct {
	Name string `json:"name"`
	Type string `json:"type"`
}
type Grid struct {
	Number  int      `json:"number"`
	Columns []Column `json:"columns"`
	Rows    [][]any  `json:"rows"`
	Count   int      `json:"count"`
	Clipped bool     `json:"clipped"`
	Command string   `json:"command"`
}
type Answer struct {
	Session     string         `json:"session"`
	PID         uint32         `json:"pid"`
	Transaction string         `json:"transaction"`
	Elapsed     int64          `json:"elapsed"`
	Grids       []Grid         `json:"grids"`
	Notices     []string       `json:"notices"`
	Error       map[string]any `json:"error,omitempty"`
}

var typeNames = map[uint32]string{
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

func (a *Answer) notice(value string) {
	if len(a.Notices) < 20 {
		a.Notices = append(a.Notices, boundedText(value, 1024))
	}
}

// Drain the complete server response to ReadyForQuery. Capping the display
// must not inject a LIMIT, stop later statements or lose the transaction.
func (s *session) run(sql string) (a Answer, err error) {
	start := time.Now()
	a.Grids = []Grid{}
	a.Notices = []string{}
	s.client.SendQuery(&pgproto3.Query{String: sql})
	if err = s.client.Flush(); err != nil {
		return a, err
	}
	budget := 1_000_000
	command := 0
	grid := Grid{Columns: []Column{}, Rows: [][]any{}}
	for {
		msg, err := s.client.Receive()
		if err != nil {
			return a, err
		}
		switch m := msg.(type) {
		case *pgproto3.RowDescription:
			for _, f := range m.Fields {
				name := typeNames[f.DataTypeOID]
				if name == "" {
					name = fmt.Sprintf("oid %d", f.DataTypeOID)
				}
				grid.Columns = append(grid.Columns, Column{string(f.Name), name})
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
				if len(grid.Columns) == 1 && grid.Columns[0].Name == "QUERY PLAN" && grid.Columns[0].Type == "json" {
					n = max(0, budget)
				}
				if len(val) > n {
					grid.Clipped = true
				}
				row[i] = boundedText(string(val), n)
				budget -= min(n, len(val))
			}
			grid.Rows = append(grid.Rows, row)
		case *pgproto3.CommandComplete:
			command++
			grid.Number = command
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
			grid = Grid{Columns: []Column{}, Rows: [][]any{}}
		case *pgproto3.ErrorResponse:
			a.Error = map[string]any{"message": boundedText(m.Message, 2000), "code": m.Code, "position": m.Position,
				"detail": boundedText(m.Detail, 2000), "hint": boundedText(m.Hint, 1000)}
		case *pgproto3.NoticeResponse:
			a.notice(m.Message)
		case *pgproto3.NotificationResponse:
			a.notice(m.Channel + ": " + m.Payload)
		case *pgproto3.CopyInResponse:
			s.client.Send(&pgproto3.CopyFail{Message: "Чтобы передать данные через COPY FROM STDIN, используй psql."})
			if err = s.client.Flush(); err != nil {
				return a, err
			}
		case *pgproto3.CopyOutResponse:
			a.notice("Чтобы получить данные через COPY TO STDOUT, используй psql.")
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
