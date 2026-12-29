package profile

import (
	"encoding/json"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/testkit"
)

func TestRetakeHistoryMustMatchOriginal(t *testing.T) {
	const id = "01.01.01"
	c, p := testkit.Catalog(t), NewProgress()
	r := course.Verdict{Feedback: "Нужно уточнение", Next: "Объясните границу", Blockers: []string{"Граница"}, Scores: []int{40, 18, 10, 8, 9},
		Items: []course.ReviewItem{{ID: id + ".01", Status: "ok", Note: "Да"}, {ID: id + ".02", Status: "revise", Note: "Нет"}}}
	for i := int64(6); i > 0; i-- {
		p.Practices[id] = append(p.Practices[id], Assessment{At: i, Review: r,
			Answers: map[string]string{id + ".01": "SELECT 1", id + ".02": "SELECT 2"}})
	}
	u := course.Unit{ID: "P01", Kind: "retake", From: id, Score: 85, Created: 7, AttemptAt: 1, Focus: []int{2}, Content: testkit.Lesson([]int{2})}
	p.Units = []course.Unit{u}
	active, err := c.Extend(p.Units)
	if err != nil || !p.valid(active) {
		t.Fatal("linked attempt should survive after five newer attempts", err)
	}
	t.Run("detach only the obsolete parent on upgrade", func(t *testing.T) {
		old := p
		old.Format = 1
		old.Current = "P01.01.02"
		raw, err := json.Marshal(old)
		if err != nil {
			t.Fatal(err)
		}
		next := old.upgrade()
		catalog, err := c.Extend(next.Units)
		if err != nil || !next.valid(catalog) || next.Current != old.Current || len(next.Practices) != 0 ||
			next.Units[0].Kind != "lesson" || len(next.Units[0].Content.Tasks) != 12 {
			t.Fatal("lost personal work or kept an obsolete reference", err)
		}
		if after, err := json.Marshal(old); err != nil || string(raw) != string(after) {
			t.Fatal("upgrade mutated its source", err)
		}
	})
	for _, modify := range []func(*course.Unit){
		func(v *course.Unit) { v.AttemptAt = 2 },
		func(v *course.Unit) { v.AttemptAt = 100 },
		func(v *course.Unit) { v.Score = 84 },
		func(v *course.Unit) { v.Focus = []int{1} },
	} {
		v := u
		modify(&v)
		p.Units = []course.Unit{v}
		if p.valid(active) {
			t.Fatal("retake disagrees with source grade or leaves unlinked archive")
		}
	}
	p.Units = []course.Unit{u}
	p.Practices[id][5].Review.Blockers = []string{}
	if p.valid(active) {
		t.Fatal("a passed attempt cannot be a retake source")
	}
	p.Practices[id] = p.Practices[id][:5]
	if p.valid(active) {
		t.Fatal("dangling retake after reset")
	}
}
