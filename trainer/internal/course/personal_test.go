package course_test

import (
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
