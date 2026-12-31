package profile

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"sqllearn/trainer/internal/testkit"
)

func trialEvidence(part, input int, status string, notes ...string) Evidence {
	return Evidence{
		Part: part, Input: input, Status: status, Skill: "Группировка", At: 1735689600000,
		Version: strings.Repeat("a", 64), Answer: strings.Repeat("b", 64), Query: strings.Repeat("c", 64),
		Detail: "Проверка на границе диапазона", Notes: notes,
	}
}

func TestEvidencePersistenceAndImport(t *testing.T) {
	// A format 2 profile saved before trials existed.
	const original = `{"revision":7,"profile":{"format":2,"current":"01.01.01.01",
		"settings":{"theme":"light","fontSize":15,"indent":4,"wrap":true,"suggest":true},
		"tasks":{"01.01.01.01":{"code":"SELECT 1","star":true,"done":false,"updated":10,
			"history":[{"at":10,"code":"SELECT 1","kind":"save"}]}},"read":{},"practices":{}}}`
	dir, catalog := t.TempDir(), testkit.Catalog(t)
	if err := os.WriteFile(filepath.Join(dir, "profile-v2.json"), []byte(original), 0600); err != nil {
		t.Fatal(err)
	}
	db, err := Open(dir, catalog)
	if err != nil {
		t.Fatal(err)
	}
	old := db.Read()
	id := old.Profile.Current
	work := old.Profile.Tasks[id]
	if old.Revision != 7 || work.Code != "SELECT 1" || len(work.Evidence) != 0 {
		t.Fatal("old task did not load correctly", old)
	}
	protocol := []string{"Две строки", "Вставка", "Ошибка 23505", "Получена 23505", "Откат"}
	work.Evidence = []Evidence{
		trialEvidence(0, 0, "match"), trialEvidence(0, 1, "mismatch"), trialEvidence(0, 2, "error"),
		trialEvidence(1, 0, "observed"), trialEvidence(2, 0, "manual", "NULL образует отдельную группу"),
		trialEvidence(3, 0, "manual", protocol...), trialEvidence(3, 1, "mismatch", protocol...),
	}
	work.Evidence[1].Separate = true
	saved, err := db.Save(Patch{Revision: old.Revision, Tasks: map[string]*Work{id: &work}})
	if err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err = Open(dir, catalog)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	backup := db.Read()
	if backup.Revision != 8 || !reflect.DeepEqual(backup, saved) || !reflect.DeepEqual(backup.Profile.Tasks[id], work) {
		t.Fatal("restart changed trial records or the original work", backup)
	}
	if backup.Profile.Tasks[id].Done || len(backup.Profile.Practices) != 0 || len(old.Profile.Tasks[id].Evidence) != 0 {
		t.Fatal("trial granted credit or modified the previous snapshot")
	}
	restored, err := db.Save(Patch{Revision: backup.Revision, Replace: &old.Profile})
	if err != nil || !reflect.DeepEqual(restored.Profile, old.Profile) {
		t.Fatal("import of an old profile retained newer evidence", err)
	}
	restored, err = db.Save(Patch{Revision: restored.Revision, Replace: &backup.Profile})
	if err != nil || restored.Revision != 10 || !reflect.DeepEqual(restored.Profile, backup.Profile) {
		t.Fatal("import lost evidence", err)
	}
}

func TestEvidenceLimits(t *testing.T) {
	work := Work{History: []Version{}}
	for part := range 32 {
		for input := range 3 {
			work.Evidence = append(work.Evidence, trialEvidence(part, input, "match"))
		}
	}
	last := &work.Evidence[95]
	last.Skill = strings.Repeat("я", 256)
	last.Detail = strings.Repeat("я", 1024)
	last.Status, last.Notes = "manual", []string{last.Detail}
	if !work.valid("warmup") {
		t.Fatal("rejected 32 parts with three inputs or inclusive byte limits")
	}
	work.Evidence = append(work.Evidence, *last)
	if work.valid("warmup") {
		t.Fatal("accepted more than 96 trials")
	}
}

func TestEvidenceRejectsInvalidEditsAndImports(t *testing.T) {
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	const id = "01.01.01.01"
	work := Work{Code: "SELECT 1", History: []Version{}, Evidence: []Evidence{trialEvidence(0, 0, "match")}}
	if _, err := db.Save(Patch{Current: id, Tasks: map[string]*Work{id: &work}}); err != nil {
		t.Fatal(err)
	}
	original, err := os.ReadFile(db.Path())
	if err != nil {
		t.Fatal(err)
	}
	// Keep an independent copy to catch in-place changes to nested maps and slices.
	var before Snapshot
	if err := json.Unmarshal(original, &before); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name   string
		change func(*Evidence)
	}{
		{"duplicate part and input", func(e *Evidence) { e.Input = 0 }},
		{"negative part", func(e *Evidence) { e.Part = -1 }},
		{"part out of range", func(e *Evidence) { e.Part = 32 }},
		{"negative input", func(e *Evidence) { e.Input = -1 }},
		{"input out of range", func(e *Evidence) { e.Input = 3 }},
		{"missing time", func(e *Evidence) { e.At = 0 }},
		{"negative time", func(e *Evidence) { e.At = -1 }},
		{"time out of range", func(e *Evidence) { e.At = 8640000000000000 }},
		{"bad version", func(e *Evidence) { e.Version = strings.Repeat("z", 64) }},
		{"bad answer", func(e *Evidence) { e.Answer = e.Answer[:63] }},
		{"bad query", func(e *Evidence) { e.Query += "0" }},
		{"missing skill", func(e *Evidence) { e.Skill = "" }},
		{"blank skill", func(e *Evidence) { e.Skill = " \t\n" }},
		{"long skill", func(e *Evidence) { e.Skill = strings.Repeat("я", 256) + "x" }},
		{"long detail", func(e *Evidence) { e.Detail = strings.Repeat("я", 1024) + "x" }},
		{"unknown status", func(e *Evidence) { e.Status = "passed" }},
		{"manual without notes", func(e *Evidence) { e.Status = "manual" }},
		{"automatic match with notes", func(e *Evidence) { e.Status, e.Notes = "match", []string{"Текст"} }},
		{"incomplete protocol", func(e *Evidence) { e.Status, e.Notes = "manual", []string{"A", "B", "C", "D"} }},
		{"extra note", func(e *Evidence) { e.Notes = []string{"A", "B", "C", "D", "E", "F"} }},
		{"empty note", func(e *Evidence) { e.Notes = []string{"A", "B", "", "D", "E"} }},
		{"blank explanation", func(e *Evidence) { e.Status, e.Notes = "manual", []string{" \n\t"} }},
		{"long note", func(e *Evidence) { e.Notes = []string{strings.Repeat("я", 1024) + "x"} }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := trialEvidence(0, 1, "mismatch")
			tc.change(&e)
			bad := Work{Code: "SELECT 2", History: []Version{}, Evidence: []Evidence{work.Evidence[0], e}}
			imported := NewProgress()
			imported.Tasks[id] = bad
			for _, patch := range []Patch{
				{Revision: before.Revision, Tasks: map[string]*Work{id: &bad}},
				{Revision: before.Revision, Replace: &imported},
			} {
				if _, err := db.Save(patch); !errors.Is(err, ErrInvalid) {
					t.Fatalf("replace=%t: expected ErrInvalid, got %v", patch.Replace != nil, err)
				}
				raw, err := os.ReadFile(db.Path())
				if err != nil || !bytes.Equal(raw, original) || !reflect.DeepEqual(db.Read(), before) {
					t.Fatal("rejected change altered profile or revision", err)
				}
			}
		})
	}
	retry, err := db.Save(Patch{Revision: before.Revision, Current: "warmup"})
	if err != nil || retry.Revision != before.Revision+1 || !reflect.DeepEqual(retry.Profile.Tasks[id], work) {
		t.Fatal("retry after rejection lost evidence or failed", err)
	}
}
