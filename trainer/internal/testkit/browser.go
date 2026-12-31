package testkit

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"

	"sqllearn/trainer/internal/course"
)

// BrowserTurn implements the synthetic learning scenario used by the browser
// tests. It inspects the wire payload, independent of the application service.
func BrowserTurn(raw []byte) string {
	var request struct {
		Input         []struct{ Text string }
		Model, Effort string
		OutputSchema  json.RawMessage
	}
	var data struct {
		Practice course.Practice
		Student  struct {
			ID      string
			Answers map[string]string
		}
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
		content, _ := json.Marshal(Lesson(data.TargetNumbers))
		return string(content)
	}
	if data.Practice.Lesson == "" || len(data.Practice.Tasks) < 12 || !bytes.Contains(request.OutputSchema, []byte(`"scores"`)) {
		return "incomplete course context"
	}
	v := course.Verdict{Feedback: "Проверка учебной версии", Next: "Сверь границы диапазона.", Scores: []int{}, Blockers: []string{}}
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
		item := course.ReviewItem{ID: t.ID, Status: "ok", Note: "Решение соответствует условию."}
		if failed && (!full || t.Number == 1 || t.Number == 3) {
			item.Status, item.Note = "revise", "Проверь случай равных значений."
		}
		v.Items = append(v.Items, item)
	}
	answer, _ := json.Marshal(v)
	return string(answer)
}
