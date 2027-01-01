package course_test

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/testkit"
)

func TestPersonalValidation(t *testing.T) {
	c := testkit.Catalog(t)
	u := course.NextUnit(nil, "lesson")
	u.Content = testkit.Lesson(nil)
	if err := u.Validate(c); err != nil {
		t.Fatal(err)
	}
	for kind, breakIt := range map[string]func(*course.Unit){
		"path":          func(x *course.Unit) { x.ID = "../" },
		"table":         func(x *course.Unit) { x.Content.Tasks[0].Tables = []string{"pg_authid"} },
		"duplicate":     func(x *course.Unit) { x.Content.Tasks[0].Text = strings.ToLower(x.Content.Tasks[1].Text) + "!" },
		"missing block": func(x *course.Unit) { x.Content.Tasks[11].Block = "D" },
		"answer link":   func(x *course.Unit) { x.Content.Context += " [go](https://example.org)" },
		"source URL":    func(x *course.Unit) { x.Content.Reading[0] = "//example.org" },
		"script":        func(x *course.Unit) { x.Content.Sections[0].SQL = "SELECT 1; DELETE FROM t;" },
		"cte": func(x *course.Unit) {
			x.Content.Sections[0].SQL = "WITH x AS (delete FROM t RETURNING *) SELECT * FROM x"
		},
		"non-existent error": func(x *course.Unit) { x.Content.Tasks[0].Targets = []int{1} },
		"short":              func(x *course.Unit) { x.Content.Tasks = x.Content.Tasks[:11] },
	} {
		x := course.NextUnit(nil, "lesson")
		x.Content = testkit.Lesson(nil)
		breakIt(&x)
		if err := x.Validate(c); err == nil {
			t.Errorf("invalid %s accepted", kind)
		}
	}
}

func TestPersonalSkills(t *testing.T) {
	catalog := testkit.Catalog(t)
	unit := course.NextUnit(nil, "import")
	unit.Content = testkit.Lesson(nil)
	for _, invalid := range [][]int{nil, {}, {0}, {-1}, {3}, {1, 1}, {1, 2, 1}} {
		unit.Content.Tasks[0].Skills = invalid
		if unit.Validate(catalog) == nil {
			t.Errorf("accepted invalid skills: %v", invalid)
		}
	}
	for i := range unit.Content.Tasks {
		unit.Content.Tasks[i].Skills = []int{1}
	}
	if unit.Validate(catalog) == nil {
		t.Fatal("accepted a skill without tasks")
	}
	unit.Content.Tasks[0].Skills = []int{2}
	if unit.Validate(catalog) == nil {
		t.Fatal("one task cannot cover both practice and independent work")
	}
	unit.Content.Tasks[1].Skills = []int{2, 1}
	if err := unit.Validate(catalog); err != nil {
		t.Fatal("a second task should complete the skill coverage", err)
	}
	if json.Unmarshal([]byte(`{"skills":null}`), new(course.Exercise)) == nil {
		t.Fatal("explicit null treated as a legacy lesson")
	}
}

func TestPersonalTrials(t *testing.T) {
	catalog := testkit.Catalog(t)
	unit := course.NextUnit(nil, "import")
	unit.Content = testkit.Lesson(nil)
	task := &unit.Content.Tasks[0]
	task.Tables = []string{}
	task.Trials = nil
	for i := range 32 {
		task.Trials = append(task.Trials, course.Trial{
			Kind: "rows", Label: fmt.Sprintf("Граница %d", i+1), Keys: []int{},
			Criteria: "Сопоставь значения на границе и за ней.",
			Inputs:   []string{"Замени 10 на 1.", "Замени 10 на -1."},
		})
	}
	if err := unit.Validate(catalog); err != nil {
		t.Fatal("rejected 32 parts with explicit inputs", err)
	}
	task.Trials = append(task.Trials, course.Trial{
		Kind: "reason", Label: "Вывод", Criteria: "Объясни обработку границы.",
		Inputs: []string{"Как влияет NULL?", "Все цены неизвестны."}, Keys: []int{},
	})
	if err := unit.Validate(catalog); err == nil {
		t.Fatal("accepted 33 parts")
	}

	for name, modify := range map[string]func(*course.Exercise){
		"missing trials":         func(t *course.Exercise) { t.Trials = nil },
		"empty trials":           func(t *course.Exercise) { t.Trials = []course.Trial{} },
		"invalid kind":           func(t *course.Exercise) { t.Trials[0].Kind = "query" },
		"duplicate label":        func(t *course.Exercise) { t.Trials[1].Label = strings.ToUpper(t.Trials[0].Label) },
		"empty label":            func(t *course.Exercise) { t.Trials[1].Label = " " },
		"multiline label":        func(t *course.Exercise) { t.Trials[1].Label = "Опыт\nс ценой" },
		"missing rule":           func(t *course.Exercise) { t.Trials[2].Criteria = "" },
		"link":                   func(t *course.Exercise) { t.Trials[2].Criteria = "Посмотри https://example.org" },
		"missing inputs":         func(t *course.Exercise) { t.Trials[0].Inputs = nil },
		"fixed without variants": func(t *course.Exercise) { t.Tables = []string{} },
		"one variant":            func(t *course.Exercise) { t.Trials[0].Inputs = []string{"Замени цену 2 на 3."} },
		"no counterexample":      func(t *course.Exercise) { t.Trials[1].Inputs = t.Trials[1].Inputs[:1] },
		"same scenarios":         func(t *course.Exercise) { t.Trials[2].Inputs[1] = t.Trials[2].Inputs[0] },
		"missing keys":           func(t *course.Exercise) { t.Trials[0].Keys = nil },
		"zero key":               func(t *course.Exercise) { t.Trials[0].Keys = []int{0} },
		"key out of range":       func(t *course.Exercise) { t.Trials[0].Keys = []int{1665} },
		"repeated key":           func(t *course.Exercise) { t.Trials[0].Keys = []int{2, 1, 2} },
		"reason sorted":          func(t *course.Exercise) { t.Trials[1].Keys = []int{1} },
		"lab sorted":             func(t *course.Exercise) { t.Trials[2].Keys = []int{1} },
	} {
		t.Run(name, func(t *testing.T) {
			bad := course.NextUnit(nil, "import")
			bad.Content = testkit.Lesson(nil)
			modify(&bad.Content.Tasks[1])
			if err := bad.Validate(catalog); err == nil {
				t.Fatal("accepted an invalid trial plan")
			}
		})
	}
}

func TestPersonalCatalogRequiresOrderedParents(t *testing.T) {
	base := testkit.Catalog(t)
	parent := course.NextUnit(nil, "import")
	parent.Content = testkit.Lesson(nil)
	child := course.Unit{
		ID: "P02", Kind: "retake", From: "P01.01", Created: 100, AttemptAt: 99,
		Focus: []int{2}, Content: testkit.Lesson([]int{2}),
	}
	// A stored retake and its source may both predate per-task trials.
	for _, lesson := range []course.Unit{parent, child} {
		for i := range lesson.Content.Tasks {
			lesson.Content.Tasks[i].Trials = nil
			lesson.Content.Tasks[i].Skills = nil
		}
	}
	active, err := base.Extend([]course.Unit{parent, child})
	if err != nil {
		t.Fatal(err)
	}
	if !active.HasTask("P02.01.01") || base.HasTask("P02.01.01") {
		t.Fatal("catalogs must stay independent")
	}
	for _, units := range [][]course.Unit{{parent, parent}, {child}, {child, parent}} {
		if _, err := base.Extend(units); err == nil {
			t.Fatal("duplicate lesson or unresolved parent accepted")
		}
	}
}
