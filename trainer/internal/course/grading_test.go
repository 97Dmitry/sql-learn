package course_test

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/testkit"
)

func TestAnswerSetAndByteLimits(t *testing.T) {
	ids := []string{"a", "b", "c"}
	maxAnswer := strings.Repeat("я", course.AnswerLimit/2)
	last := strings.Repeat("z", 52<<10)
	for _, tt := range []struct {
		name    string
		answers map[string]string
		want    error
	}{
		{"boundary", map[string]string{"a": maxAnswer, "b": maxAnswer, "c": last}, nil},
		{"total", map[string]string{"a": maxAnswer, "b": maxAnswer, "c": last + "!"}, course.ErrSubmissionSize},
		{"individual", map[string]string{"a": maxAnswer + "!", "b": "b", "c": "c"}, course.ErrAnswers},
		{"wrong id", map[string]string{"a": "a", "b": "b", "d": "d"}, course.ErrAnswers},
		{"blank", map[string]string{"a": "a", "b": "\t \n", "c": "c"}, course.ErrAnswers},
	} {
		t.Run(tt.name, func(t *testing.T) {
			if err := course.ValidateAnswers(ids, tt.answers); !errors.Is(err, tt.want) {
				t.Fatalf("got %v, want %v", err, tt.want)
			}
		})
	}
}

func TestRetakeCriteria(t *testing.T) {
	c := testkit.Catalog(t)
	p, ok := c.ForTask("01.01.01.01")
	if !ok || !c.HasTask("warmup") {
		t.Fatal("missing task")
	}
	if _, ok := c.ForTask("warmup"); ok {
		t.Fatal("warmup became gradable")
	}
	for _, tt := range []struct {
		name     string
		total    int
		status   string
		blockers []string
		passed   bool
		focus    []int
	}{
		{"threshold", 70, "ok", []string{}, true, nil},
		{"below threshold", 69, "revise", []string{}, false, []int{2}},
		{"unresolved evidence", 95, "unclear", []string{}, false, []int{2}},
		{"practice blocker", 95, "ok", []string{"Общее нарушение"}, false, []int{1, 2}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			v := course.Verdict{
				Feedback: "Отзыв", Next: "Повторить", Blockers: tt.blockers,
				Scores: []int{tt.total - 55, 20, 15, 10, 10},
				Items: []course.ReviewItem{
					{ID: p.Tasks[1].ID, Status: tt.status, Note: "Второе"},
					{ID: p.Tasks[0].ID, Status: "ok", Note: "Первое"},
				},
			}
			if !v.Valid(p.IDs(), true) {
				t.Fatal("valid report rejected")
			}
			score, focus, passed := v.Remediation(p)
			if score != tt.total || passed != tt.passed || !slices.Equal(focus, tt.focus) {
				t.Fatalf("score=%d, focus=%v, passed=%t", score, focus, passed)
			}
			v.Items[1].ID = v.Items[0].ID
			if v.Valid(p.IDs(), true) {
				t.Fatal("two items for the same answer")
			}
		})
	}
}
