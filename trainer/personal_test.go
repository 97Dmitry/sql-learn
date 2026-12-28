package main

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/testkit"
)

func fixtureTurn(raw []byte) string {
	var request struct {
		Input         []struct{ Text string }
		Model, Effort string
		OutputSchema  json.RawMessage
	}
	var data struct {
		Practice      course.Practice
		Student       submission
		Topic         string
		TargetNumbers []int
		Answers       map[string]string
		Feedback      course.Verdict
	}
	if json.Unmarshal(raw, &request) != nil || len(request.Input) != 1 || json.Unmarshal([]byte(request.Input[0].Text), &data) != nil ||
		request.Model != "advanced" || request.Effort != "high" {
		return "invalid fixture parameters"
	}
	if data.Student.ID == "" {
		if !bytes.Contains(request.OutputSchema, []byte(`"sections"`)) || (data.Topic == "" &&
			(!slices.Equal(data.TargetNumbers, []int{1, 3}) || data.Answers != nil || len(data.Feedback.Blockers) == 0)) {
			return "invalid retake parameters"
		}
		content, _ := json.Marshal(testkit.Lesson(data.TargetNumbers))
		return string(content)
	}
	if data.Practice.Lesson == "" || len(data.Practice.Tasks) < 12 || !bytes.Contains(request.OutputSchema, []byte(`"scores"`)) {
		return "incomplete course context"
	}
	v := course.Verdict{Feedback: "Проверка учебной версии", Next: "Сверьте границы диапазона.", Scores: []int{}, Blockers: []string{}}
	full := data.Practice.ID == data.Student.ID
	failed := !strings.HasPrefix(data.Practice.ID, "P")
	if full {
		v.Scores = []int{40, 18, 10, 8, 9}
		if failed {
			v.Blockers = []string{"Ошибка при одинаковых ценах"}
		}
	}
	for _, t := range data.Practice.Tasks {
		if !full && t.ID != data.Student.ID {
			continue
		}
		if strings.TrimSpace(data.Student.Answers[t.ID]) == "" {
			return "missing answer"
		}
		item := course.ReviewItem{ID: t.ID, Status: "ok", Note: "Контракт соблюдён."}
		if failed && (!full || t.Number == 1 || t.Number == 3) {
			item.Status, item.Note = "revise", "Проверьте случай равных значений."
		}
		v.Items = append(v.Items, item)
	}
	answer, _ := json.Marshal(v)
	return string(answer)
}

func TestRetakeUsesOnlySelectedAttempt(t *testing.T) {
	c, p := testkit.Catalog(t), profile.NewProgress()
	const id = "01.01.01"
	r := course.Verdict{Feedback: "Нужно уточнение", Next: "Объясните границу", Blockers: []string{"Граница"}, Scores: []int{40, 18, 10, 8, 9},
		Items: []course.ReviewItem{{ID: id + ".01", Status: "ok", Note: "Да"}, {ID: id + ".02", Status: "revise", Note: "Нет"}}}
	p.Practices[id] = []profile.Assessment{
		{At: 200, Review: r, Answers: map[string]string{id + ".01": "outsideAttempt"}},
		{At: 100, Review: r, Answers: map[string]string{id + ".02": "privateAnswer"}},
	}
	q := lessonRequest{Kind: "retake", From: id, AttemptAt: 100}
	for _, share := range []bool{false, true} {
		q.Share = share
		u, a, err := q.prepare(p, c)
		if err != nil || !slices.Equal(u.Focus, []int{2}) || u.Score != 85 || bytes.Contains(a.payload, []byte("outsideAttempt")) ||
			bytes.Contains(a.payload, []byte("privateAnswer")) != share {
			t.Fatal("incorrect assessment selection", err)
		}
		u.Content = testkit.Lesson(nil)
		if u.Validate(c) == nil {
			t.Fatal("retake skipped a failed exercise")
		}
		u.Content = testkit.Lesson(u.Focus)
		if err := u.Validate(c); err != nil {
			t.Fatal(err)
		}
	}
	p.Practices[id][1].Review.Blockers = []string{}
	if _, _, err := q.prepare(p, c); err == nil {
		t.Fatal("passed attempt accepted")
	}
	p.Practices[id][1].Review.Items[1].Status = "unclear"
	if _, _, err := q.prepare(p, c); err != nil {
		t.Fatal(err)
	}
	q.AttemptAt = 99
	if _, _, err := q.prepare(p, c); err == nil {
		t.Fatal("non-existent attempt accepted")
	}
}

func TestLessonPreviewAndPersistence(t *testing.T) {
	dir, c := t.TempDir(), testkit.Catalog(t)
	db, err := profile.Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	s := server{store: db}
	raw, _ := json.Marshal(testkit.Lesson(nil))
	req := httptest.NewRequest("POST", "/api/lesson/preview", bytes.NewReader(raw))
	w := httptest.NewRecorder()
	s.personalLesson(w, req)
	var u course.Unit
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &u) != nil || u.Kind != "import" || len(db.Read().Profile.Units) != 0 {
		t.Fatal("unexpected preview", w.Code)
	}
	p := profile.NewProgress()
	p.Units = []course.Unit{u}
	p.Current = "P01.01.02"
	p.Read["personal/P01/01.md"] = true
	if _, err := db.Save(profile.Patch{Replace: &p}); err != nil {
		t.Fatal(err)
	}
	db.Close()
	db, err = profile.Open(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	snap, active := db.Material()
	if material, ok := active.Practice("P01.01"); !ok || snap.Revision != 1 || snap.Profile.Current != p.Current || len(material.Tasks) != 12 || c.HasTask(p.Current) {
		t.Fatal("personal course was lost or changed the bundled catalog")
	}
	if _, _, _, err := (submission{ID: p.Current, Answers: map[string]string{p.Current: "SELECT 1"}}).prepare(active); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Extend([]course.Unit{u, u}); err == nil {
		t.Fatal("duplicate unit accepted")
	}
	child := course.Unit{ID: "P02", Kind: "retake", From: "P01.01", Created: 100, AttemptAt: 99, Focus: []int{2}, Content: testkit.Lesson([]int{2})}
	if _, err := c.Extend([]course.Unit{u, child}); err != nil {
		t.Fatal(err)
	}
	if _, err := c.Extend([]course.Unit{child}); err == nil {
		t.Fatal("orphaned retake accepted")
	}
}
