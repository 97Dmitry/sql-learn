package lab

import (
	"bytes"
	"testing"

	"github.com/jackc/pgx/v5/pgproto3"
)

func TestLabWireResults(t *testing.T) {
	var source, submitted bytes.Buffer
	write := func(m pgproto3.BackendMessage) {
		data, err := m.Encode(nil)
		if err != nil {
			t.Fatal(err)
		}
		source.Write(data)
	}
	write(&pgproto3.RowDescription{Fields: []pgproto3.FieldDescription{{Name: []byte("n"), DataTypeOID: 1700}, {Name: []byte("s"), DataTypeOID: 25}}})
	for range 502 {
		write(&pgproto3.DataRow{Values: [][]byte{[]byte("987654321098765432.00"), nil}})
	}
	write(&pgproto3.CommandComplete{CommandTag: []byte("SELECT 502")})
	write(&pgproto3.NoticeResponse{Message: "проверка"})
	write(&pgproto3.ErrorResponse{Code: "22012", Message: "division by zero", Position: 5})
	write(&pgproto3.ReadyForQuery{TxStatus: 'E'})
	conn := &session{client: pgproto3.NewFrontend(&source, &submitted)}
	result, err := conn.run("SELECT 1")
	if err != nil || result.Transaction != "E" || result.Error["code"] != "22012" || len(result.Notices) != 1 || len(result.Grids) != 1 {
		t.Fatal(err)
	}
	g := result.Grids[0]
	if len(g.Rows) != 500 || !g.Clipped || g.Count != 502 || g.Rows[0][0] != "987654321098765432.00" || g.Rows[0][1] != nil {
		t.Fatal("truncation, precision or NULL regression")
	}
}
