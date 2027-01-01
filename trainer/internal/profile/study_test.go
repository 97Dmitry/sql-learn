package profile

import (
	"bytes"
	"encoding/json"
	"errors"
	"os"
	"reflect"
	"strings"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/strictjson"
	"sqllearn/trainer/internal/testkit"
)

const (
	studyTime = int64(1_741_478_400_000)
	studyDay  = 86_400_000
	studyHash = "ab0123456789cdefab0123456789cdefab0123456789cdefab0123456789cdef"
)

func scheduledAttempt(at int64, kind string, days int) StudyEvent {
	return StudyEvent{
		At: at, Kind: kind, Answer: studyHash,
		StudySchedule: &StudySchedule{Interval: days, Due: at + int64(days)*studyDay},
	}
}

func TestStudyPersistenceAndReset(t *testing.T) {
	dir, catalog := t.TempDir(), testkit.Catalog(t)
	db, err := Open(dir, catalog)
	if err != nil {
		t.Fatal(err)
	}
	const id = "01.01.01.01"
	work := Work{Code: "SELECT 2", History: []Version{{At: studyTime, Kind: "save", Code: "SELECT 1"}}}
	legacy, err := db.Save(Patch{Current: id, Tasks: map[string]*Work{id: &work}})
	if err != nil || len(legacy.Profile.Tasks[id].Study) != 0 {
		t.Fatal("profile without a schedule rejected", err)
	}
	// Decode exactly the flat fields sent by the browser. Both indices can be zero.
	const trialJSON = `{"at":1741478400001,"kind":"trial","detail":"Проверка границы","part":0,"input":0,"separate":true,
		"answer":"` + studyHash + `","result":"match","version":"` + studyHash + `","query":"` + studyHash + `"}`
	var trial StudyEvent
	if err := strictjson.Decode(strings.NewReader(trialJSON), &trial); err != nil {
		t.Fatal(err)
	}
	if trial.StudyTrial == nil || !trial.Separate {
		t.Fatal("lost the record of an independently edited trial")
	}
	work.Study = []StudyEvent{
		{At: studyTime + 7*studyDay, Kind: "revision", Answer: strings.Repeat("c", 64)},
		scheduledAttempt(studyTime+6*studyDay, "independent", 7),
		scheduledAttempt(studyTime+3*studyDay, "independent", 3),
		scheduledAttempt(studyTime+2*studyDay, "independent", 1),
		scheduledAttempt(studyTime+studyDay, "assisted", 1),
		{At: studyTime + 4, Kind: "comparison", Answer: studyHash},
		{At: studyTime + 3, Kind: "observation", Answer: studyHash, Detail: "Получены две строки."},
		{At: studyTime + 2, Kind: "prediction", Answer: studyHash, Detail: "Ожидаю одну строку."},
		trial,
		scheduledAttempt(studyTime, "difficult", 1),
	}
	for i := range work.Study {
		if kind := work.Study[i].Kind; kind != "trial" && kind != "comparison" {
			work.Study[i].Code = "SELECT 1"
		}
	}
	work.Study[0].Code = strings.Repeat("я", 2048)
	saved, err := db.Save(Patch{Revision: legacy.Revision, Tasks: map[string]*Work{id: &work}})
	if err != nil {
		t.Fatal(err)
	}
	// Reading a chapter and returning after a missed session cannot shift a due date.
	reading, err := db.Save(Patch{Revision: saved.Revision, Current: "warmup", Read: map[string]bool{"lesson.md": true}})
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
	if backup.Revision != reading.Revision || !reflect.DeepEqual(backup.Profile.Tasks[id], work) ||
		backup.Profile.Tasks[id].Done || len(backup.Profile.Practices) != 0 {
		t.Fatal("restart changed the history, due date, or grade")
	}
	reset, err := db.Save(Patch{Revision: backup.Revision, Tasks: map[string]*Work{id: nil}})
	if err != nil || len(reset.Profile.Tasks) != 0 || !reset.Profile.Read["lesson.md"] {
		t.Fatal("task reset retained events or lost reading progress", err)
	}
	imported, err := db.Save(Patch{Revision: reset.Revision, Replace: &backup.Profile})
	if err != nil || !reflect.DeepEqual(imported.Profile.Tasks[id], work) {
		t.Fatal("import lost study events", err)
	}
	old, err := db.Save(Patch{Revision: imported.Revision, Replace: &legacy.Profile})
	if err != nil || len(old.Profile.Tasks[id].Study) != 0 || old.Profile.Tasks[id].Code != work.Code {
		t.Fatal("old profile retained a newer schedule or lost its draft", err)
	}
}

func TestStudyPersonalLessonsAndRetake(t *testing.T) {
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	p := NewProgress()
	legacy := testkit.Lesson(nil)
	for i := range legacy.Tasks {
		legacy.Tasks[i].Trials = nil
		legacy.Tasks[i].Skills = nil
	}
	const source = "01.01.01"
	p.Practices[source] = []Assessment{{
		At: 1, Answers: map[string]string{source + ".01": "SELECT 1", source + ".02": "SELECT 2"},
		Review: course.Verdict{
			Feedback: "Проверь границу.", Next: "Повтори отбор.", Scores: []int{40, 18, 10, 8, 9},
			Blockers: []string{"Потеря строк"}, Items: []course.ReviewItem{
				{ID: source + ".01", Status: "ok", Note: "Верно."},
				{ID: source + ".02", Status: "revise", Note: "Пропущено равенство."},
			},
		},
	}}
	p.Units = []course.Unit{
		{ID: "P01", Kind: "lesson", Created: 2, Content: legacy},
		{ID: "P02", Kind: "import", Created: 3, Content: testkit.Lesson(nil)},
		{ID: "P03", Kind: "retake", Created: 4, Content: testkit.Lesson([]int{2}),
			From: source, Score: 85, AttemptAt: 1, Focus: []int{2}},
	}
	for i, id := range []string{"warmup", source + ".02", "P01.01.01", "P02.01.01", "P03.01.01"} {
		p.Tasks[id] = Work{History: []Version{}, Study: []StudyEvent{scheduledAttempt(studyTime+int64(i), "independent", 1)}}
	}
	saved, err := db.Save(Patch{Replace: &p})
	if err != nil {
		t.Fatal(err)
	}
	next, err := db.Save(Patch{Revision: saved.Revision, Tasks: map[string]*Work{"P03.01.01": nil}})
	if err != nil || len(next.Profile.Tasks) != 4 || len(next.Profile.Practices[source][0].Review.Blockers) != 1 {
		t.Fatal("retake reset changed the source assessment", err)
	}
	for id, w := range next.Profile.Tasks {
		if !reflect.DeepEqual(w, p.Tasks[id]) {
			t.Fatal("reset changed the schedule of another task", id)
		}
	}
	clean := NewProgress()
	cleared, err := db.Save(Patch{Revision: next.Revision, Replace: &clean})
	if err != nil || !reflect.DeepEqual(cleared.Profile, clean) {
		t.Fatal("full reset retained study history", err)
	}
}

func TestStudyLimitsAndInvalidChanges(t *testing.T) {
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	const id = "01.01.01.01"
	work := Work{Code: "SELECT 1", History: []Version{}}
	for i := range 100 {
		work.Study = append(work.Study, StudyEvent{At: studyTime - int64(i), Kind: "revision", Answer: studyHash})
	}
	work.Study[0].Detail = strings.Repeat("я", 1024)
	for i, result := range []string{"match", "mismatch", "manual", "error", "observed"} {
		part, input := 31, 2
		work.Study[i].Kind = "trial"
		work.Study[i].StudyTrial = &StudyTrial{Part: &part, Input: &input, Result: result, Version: studyHash, Query: studyHash}
	}
	if _, err := db.Save(Patch{Tasks: map[string]*Work{id: &work}}); err != nil {
		t.Fatal("rejected 100 events or inclusive trial limits", err)
	}
	original, err := os.ReadFile(db.Path())
	if err != nil {
		t.Fatal(err)
	}
	var before Snapshot
	if err := json.Unmarshal(original, &before); err != nil {
		t.Fatal(err)
	}
	for name, modify := range map[string]func(*Work){
		"too many": func(w *Work) {
			w.Study = append([]StudyEvent{scheduledAttempt(studyTime+1, "independent", 1)}, work.Study...)
		},
		"duplicate time":         func(w *Work) { w.Study[0].At = w.Study[1].At },
		"reversed":               func(w *Work) { w.Study[0].At = w.Study[1].At - 1 },
		"zero time":              func(w *Work) { w.Study[1] = scheduledAttempt(0, "assisted", 1) },
		"negative time":          func(w *Work) { w.Study[1] = scheduledAttempt(-1, "assisted", 1) },
		"time beyond browser":    func(w *Work) { w.Study[0].At = 8_640_000_000_000_000 },
		"invalid answer":         func(w *Work) { w.Study[0].Answer = strings.Repeat("z", 64) },
		"oversized detail":       func(w *Work) { w.Study[0].Detail += "x" },
		"oversized code":         func(w *Work) { w.Study[1].Code = strings.Repeat("я", 2048) + "x" },
		"trial with code":        func(w *Work) { w.Study[0].Code = "SELECT 1" },
		"comparison with code":   func(w *Work) { w.Study[1] = StudyEvent{At: 1, Kind: "comparison", Answer: studyHash, Code: "SELECT 1"} },
		"unknown kind":           func(w *Work) { w.Study[1].Kind = "passed"; w.Study[1].StudySchedule = nil },
		"missing schedule":       func(w *Work) { w.Study[1].StudySchedule = nil },
		"unexpected schedule":    func(w *Work) { w.Study[1].Kind = "comparison" },
		"wrong interval":         func(w *Work) { w.Study[1] = scheduledAttempt(studyTime-1, "independent", 2) },
		"assisted three days":    func(w *Work) { w.Study[1] = scheduledAttempt(studyTime-1, "assisted", 3) },
		"difficult seven days":   func(w *Work) { w.Study[1] = scheduledAttempt(studyTime-1, "difficult", 7) },
		"incorrect due":          func(w *Work) { w.Study[1].Due++ },
		"due beyond browser":     func(w *Work) { w.Study[0] = scheduledAttempt(8_640_000_000_000_000-studyDay, "independent", 1) },
		"trial with schedule":    func(w *Work) { w.Study[0].StudySchedule = w.Study[1].StudySchedule },
		"other event with trial": func(w *Work) { w.Study[0].Kind = "observation" },
		"missing trial":          func(w *Work) { w.Study[0].StudyTrial = nil },
		"missing part":           func(w *Work) { w.Study[0].Part = nil },
		"missing input":          func(w *Work) { w.Study[0].Input = nil },
		"negative part":          func(w *Work) { *w.Study[0].Part = -1 },
		"part too high":          func(w *Work) { *w.Study[0].Part = 32 },
		"negative input":         func(w *Work) { *w.Study[0].Input = -1 },
		"input too high":         func(w *Work) { *w.Study[0].Input = 3 },
		"unknown result":         func(w *Work) { w.Study[0].Result = "passed" },
		"invalid version":        func(w *Work) { w.Study[0].Version = studyHash[:63] },
		"missing query":          func(w *Work) { w.Study[0].Query = "" },
	} {
		t.Run(name, func(t *testing.T) {
			trial := *work.Study[0].StudyTrial
			trial.Part, trial.Input = new(int), new(int)
			bad := Work{History: []Version{}, Study: []StudyEvent{work.Study[0], scheduledAttempt(studyTime-1, "independent", 1)}}
			bad.Study[0].StudyTrial = &trial
			modify(&bad)
			replacement := NewProgress()
			replacement.Tasks[id] = bad
			for _, patch := range []Patch{
				{Revision: before.Revision, Tasks: map[string]*Work{id: &bad}},
				{Revision: before.Revision, Replace: &replacement},
			} {
				if _, err := db.Save(patch); !errors.Is(err, ErrInvalid) {
					t.Fatalf("replace=%t: expected ErrInvalid, got %v", patch.Replace != nil, err)
				}
				raw, err := os.ReadFile(db.Path())
				if err != nil || !bytes.Equal(raw, original) || !reflect.DeepEqual(db.Read(), before) {
					t.Fatal("invalid study event changed the profile or revision", err)
				}
			}
		})
	}
}
