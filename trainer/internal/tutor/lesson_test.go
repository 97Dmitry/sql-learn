package tutor

import (
	"bytes"
	"slices"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/testkit"
)

func TestRetakeUsesOnlySelectedAttempt(t *testing.T) {
	c, p := testkit.Catalog(t), profile.NewProgress()
	const id = "01.01.01"
	r := course.Verdict{Feedback: "Нужно уточнение", Next: "Объясните границу", Blockers: []string{"Граница"}, Scores: []int{40, 18, 10, 8, 9},
		Items: []course.ReviewItem{{ID: id + ".01", Status: "ok", Note: "Да"}, {ID: id + ".02", Status: "revise", Note: "Нет"}}}
	p.Practices[id] = []profile.Assessment{
		{At: 200, Review: r, Answers: map[string]string{id + ".01": "outsideAttempt"}},
		{At: 100, Review: r, Answers: map[string]string{id + ".02": "privateAnswer"}},
	}
	q := LessonRequest{Kind: "retake", From: id, AttemptAt: 100}
	for _, share := range []bool{false, true} {
		q.Share = share
		u, a, err := q.prepare(p, c)
		if err != nil || !slices.Equal(u.Focus, []int{2}) || u.Score != 85 || bytes.Contains(a.Payload, []byte("outsideAttempt")) ||
			bytes.Contains(a.Payload, []byte("privateAnswer")) != share {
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
