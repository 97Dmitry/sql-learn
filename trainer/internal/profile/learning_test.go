package profile

import (
	"bytes"
	"encoding/json"
	"errors"
	"reflect"
	"strconv"
	"strings"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/strictjson"
	"sqllearn/trainer/internal/testkit"
)

func projectExample() *Learning {
	var evidence []ProjectEvidence
	for _, kind := range []string{"comparison", "diagram", "variant", "steps", "plan", "journal", "observation", "check"} {
		evidence = append(evidence, ProjectEvidence{Kind: kind, Text: "Проверка <2>\n" + kind})
	}
	version := ProjectVersion{At: 20, Code: "SELECT 2", Note: "Две позиции", Evidence: evidence}
	return &Learning{
		Goal: &LearningGoal{Kind: "project", ID: "sales"}, Project: "sales", Stage: "lines",
		Projects: map[string]ProjectWork{
			"sales": {
				Stage: "lines", Defense: "Сверка по заказам", Defended: 30, DefenseStages: []string{"lines"},
				Answers: map[string]string{"orders": "2", "revenue": "150,00"},
				Tasks: map[string]ProjectDraft{
					"lines": {
						Updated: 20, Done: 20, Code: version.Code, Note: version.Note,
						Versions: []ProjectVersion{version, {At: 10, Code: "SELECT 1", Evidence: []ProjectEvidence{}}},
					},
					"retired": {Note: "Старый этап", Updated: 11, Versions: []ProjectVersion{}},
				},
			},
			"slow-report": {Stage: "measure", Tasks: map[string]ProjectDraft{
				"measure": {Code: "EXPLAIN SELECT 1", Updated: 15, Versions: []ProjectVersion{}},
			}},
		},
	}
}

func TestProjectDefenseAnswers(t *testing.T) {
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	learning := projectExample()
	learning.Stage = "defense"
	work := learning.Projects["sales"]
	work.Stage = learning.Stage
	work.Answers = map[string]string{}
	for i := range 64 {
		work.Answers["metric-"+strconv.Itoa(i)] = strings.Repeat("я", 128)
	}
	learning.Projects["sales"] = work
	saved, err := db.Save(Patch{Learning: learning})
	if err != nil || !reflect.DeepEqual(saved.Profile.Learning, learning) {
		t.Fatal("defense tab or inclusive answer limits rejected", err)
	}
	if _, ok := work.Tasks["defense"]; ok {
		t.Fatal("defense tab became a task")
	}
	invalid := projectExample()
	invalid.Stage = "defense"
	work = invalid.Projects["sales"]
	work.Stage, work.DefenseStages = "defense", nil
	invalid.Projects["sales"] = work
	if _, err := db.Save(Patch{Revision: saved.Revision, Learning: invalid}); !errors.Is(err, ErrInvalid) {
		t.Fatal("defense tab allowed completion with no stages", err)
	}
}

func TestLearningRoundTrip(t *testing.T) {
	dir, catalog := t.TempDir(), testkit.Catalog(t)
	db, err := Open(dir, catalog)
	if err != nil {
		t.Fatal(err)
	}
	const id = "01.01.01.01"
	legacy, err := db.Save(Patch{Current: id, Tasks: map[string]*Work{id: {Code: "SELECT 9", History: []Version{}}}})
	if err != nil || legacy.Profile.Learning != nil {
		t.Fatal("format 2 without learning", err)
	}
	saved, err := db.Save(Patch{Revision: legacy.Revision, Learning: projectExample()})
	if err != nil {
		t.Fatal(err)
	}
	// The profile download excludes revision. The local profile file includes it.
	raw, err := json.Marshal(saved.Profile)
	if err != nil {
		t.Fatal(err)
	}
	var imported Progress
	if err := strictjson.Decode(bytes.NewReader(raw), &imported); err != nil {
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
	if !reflect.DeepEqual(db.Read(), saved) || !reflect.DeepEqual(imported.Learning, projectExample()) {
		t.Fatal("lost route, version or evidence")
	}
	clean := NewProgress()
	reset, err := db.Save(Patch{Revision: saved.Revision, Replace: &clean})
	if err != nil || !reflect.DeepEqual(reset.Profile, clean) {
		t.Fatal("full reset retained project work", err)
	}
	restored, err := db.Save(Patch{Revision: reset.Revision, Replace: &imported})
	if err != nil || !reflect.DeepEqual(restored.Profile, saved.Profile) {
		t.Fatal("import changed the profile", err)
	}
	without, err := db.Save(Patch{Revision: restored.Revision, Learning: &Learning{}})
	if err != nil || !reflect.DeepEqual(without.Profile.Learning, &Learning{}) {
		t.Fatal("could not reset route and projects", err)
	}
	without.Profile.Learning = nil
	if !reflect.DeepEqual(without.Profile, legacy.Profile) {
		t.Fatal("project completion changed a practice or an answer")
	}
	old, err := db.Save(Patch{Revision: without.Revision, Replace: &legacy.Profile})
	if err != nil || !reflect.DeepEqual(old.Profile, legacy.Profile) {
		t.Fatal("previous format 2 backup retained project state", err)
	}
}

func TestLearningValidation(t *testing.T) {
	// Well-formed IDs from an older course are resolved by the browser.
	for _, goal := range []LearningGoal{{"skill", "01.01.01"}, {"skill", "P100.01"}, {"module", "P"}, {"module", "01"}, {"project", "old-project"}} {
		if !(&Learning{Goal: &goal}).valid() {
			t.Fatal("rejected goal", goal)
		}
	}
	for kind, maxBytes := range map[string]int{"plan": projectTextLimit, "journal": projectJournalLimit} {
		item := ProjectEvidence{Kind: kind, Text: strings.Repeat("я", maxBytes/2)}
		if !item.valid() {
			t.Fatal("rejected inclusive limit", kind)
		}
		item.Text += "x"
		if item.valid() {
			t.Fatal("accepted oversized item", kind)
		}
	}
	if strictjson.Decode(strings.NewReader(`{"learning":{"score":100}}`), &Patch{}) == nil {
		t.Fatal("accepted a grade in project data")
	}
	db, err := Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	before := db.Read()
	for name, modify := range map[string]func(l *Learning, w *ProjectWork, d *ProjectDraft){
		"unknown goal":     func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Goal.Kind = "grade" },
		"invalid skill":    func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Goal = &LearningGoal{"skill", "P01.00"} },
		"invalid module":   func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Goal = &LearningGoal{"module", "01.01"} },
		"invalid project":  func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Goal.ID = "../sales" },
		"unsafe key":       func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Projects["constructor"] = l.Projects["sales"] },
		"different stages": func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Stage = "other" },
		"stage alone":      func(l *Learning, _ *ProjectWork, _ *ProjectDraft) { l.Project = "" },
		"unsafe stage":     func(_ *Learning, w *ProjectWork, d *ProjectDraft) { w.Tasks["__proto__"] = *d },
		"unsafe metric":    func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.Answers["constructor"] = "1" },
		"invalid metric":   func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.Answers["../metric"] = "1" },
		"oversized answer": func(_ *Learning, w *ProjectWork, _ *ProjectDraft) {
			w.Answers["orders"] = strings.Repeat("я", 128) + "x"
		},
		"too many answers": func(_ *Learning, w *ProjectWork, _ *ProjectDraft) {
			w.Answers = map[string]string{}
			for i := range 65 {
				w.Answers["metric-"+strconv.Itoa(i)] = "1"
			}
		},
		"no defense":           func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.Defense = " " },
		"missing stages":       func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.DefenseStages = nil },
		"missing defense date": func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.Defended = 0 },
		"unknown stage":        func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.DefenseStages = []string{"lines", "absent"} },
		"duplicate stage":      func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.DefenseStages = []string{"lines", "lines"} },
		"unfinished stage":     func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.DefenseStages = []string{"lines", "retired"} },
		"early defense":        func(_ *Learning, w *ProjectWork, _ *ProjectDraft) { w.Defended = 19 },
		"long defense": func(_ *Learning, w *ProjectWork, _ *ProjectDraft) {
			w.Defense = strings.Repeat("x", course.AnswerLimit+1)
		},
		"incomplete":        func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Done = 0 },
		"edited query":      func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Code += " " },
		"edited note":       func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Note += " " },
		"edited after done": func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Updated++ },
		"no versions":       func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Versions = []ProjectVersion{} },
		"duplicate time":    func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Versions[1].At = 20 },
		"future version":    func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Versions[0].At++ },
		"long note": func(_ *Learning, _ *ProjectWork, d *ProjectDraft) {
			d.Versions[1].Note = strings.Repeat("я", projectNoteLimit/2+1)
		},
		"no evidence":      func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Versions[0].Evidence = []ProjectEvidence{} },
		"empty evidence":   func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Versions[0].Evidence[0].Text = " " },
		"unknown evidence": func(_ *Learning, _ *ProjectWork, d *ProjectDraft) { d.Versions[0].Evidence[0].Kind = "assessment" },
	} {
		t.Run(name, func(t *testing.T) {
			l := projectExample()
			work := l.Projects["sales"]
			draft := work.Tasks["lines"]
			modify(l, &work, &draft)
			work.Tasks["lines"] = draft
			l.Projects["sales"] = work
			p := NewProgress()
			p.Learning = l
			for _, patch := range []Patch{{Learning: l}, {Replace: &p}} {
				if _, err := db.Save(patch); !errors.Is(err, ErrInvalid) || !reflect.DeepEqual(db.Read(), before) {
					t.Fatalf("invalid project data changed profile, replace=%t, err=%v", patch.Replace != nil, err)
				}
			}
		})
	}
}
