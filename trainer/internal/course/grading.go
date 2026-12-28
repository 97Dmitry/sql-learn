package course

import (
	"slices"
	"strings"

	"sqllearn/trainer/internal/llm"
)

type ReviewItem struct {
	ID     string `json:"id"`
	Status string `json:"status"`
	Note   string `json:"note"`
}

type Verdict struct {
	Model    string       `json:"model,omitempty"`
	Effort   string       `json:"effort,omitempty"`
	Feedback string       `json:"feedback"`
	Next     string       `json:"next"`
	Blockers []string     `json:"blockers"`
	Scores   []int        `json:"scores"`
	Items    []ReviewItem `json:"items"`
}

func filled(s string, max int) bool {
	return strings.TrimSpace(s) != "" && len(s) <= max
}

// Valid checks that every requested task is assessed exactly once. A review
// of one task cannot establish a grade for the entire practice.
func (v Verdict) Valid(ids []string, full bool) bool {
	if len(ids) == 0 || (!full && len(ids) != 1) || !llm.ValidChoice(v.Model, v.Effort) ||
		!filled(v.Feedback, 8192) || !filled(v.Next, 4096) || v.Scores == nil ||
		v.Blockers == nil || len(v.Blockers) > 40 || len(v.Items) != len(ids) {
		return false
	}
	for _, b := range v.Blockers {
		if !filled(b, 2048) {
			return false
		}
	}
	remaining := make(map[string]bool)
	for _, id := range ids {
		remaining[id] = true
	}
	for _, i := range v.Items {
		if !remaining[i.ID] || !filled(i.Note, 4096) ||
			(i.Status != "ok" && i.Status != "revise" && i.Status != "unclear") {
			return false
		}
		delete(remaining, i.ID)
	}
	if !full {
		return len(v.Scores) == 0 && (len(v.Blockers) == 0 || v.Items[0].Status != "ok")
	}
	limits := [...]int{45, 20, 15, 10, 10}
	if len(v.Scores) != len(limits) {
		return false
	}
	for i, n := range v.Scores {
		if n < 0 || n > limits[i] {
			return false
		}
	}
	return true
}

// Remediation is used both when requesting a retake and reopening an archive.
// A blocking issue for the whole practice requires a new attempt across all topics.
func (v Verdict) Remediation(pr Practice) (score int, focus []int, passed bool) {
	for _, n := range v.Scores {
		score += n
	}
	passed = score >= 70 && len(v.Blockers) == 0
	ids := pr.IDs()
	for _, issue := range v.Items {
		if issue.Status == "unclear" {
			passed = false
		}
		if issue.Status != "ok" {
			focus = append(focus, slices.Index(ids, issue.ID)+1)
		}
	}
	if !passed && len(focus) == 0 {
		for _, t := range pr.Tasks {
			focus = append(focus, t.Number)
		}
	}
	slices.Sort(focus)
	return
}
