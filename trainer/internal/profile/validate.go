package profile

import (
	"regexp"
	"slices"
	"strings"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/llm"
)

const (
	historyLimit   = 20
	studyLimit     = 100
	recentAttempts = 5
)

func (p Progress) valid(c *course.Catalog) bool {
	if p.Format != currentFormat || !p.Learning.valid() || !p.Settings.valid() || !c.HasTask(p.Current) ||
		p.Tasks == nil || p.Read == nil || p.Practices == nil {
		return false
	}
	for key := range p.Read {
		if !c.HasDocument(key) {
			return false
		}
	}
	for id, w := range p.Tasks {
		if !c.HasTask(id) || !w.valid(id) {
			return false
		}
	}
	return p.validAttempts(c)
}

// Keep keys independent of the current catalog: a later version may retire
// a suggestion while the rest of the learner's profile remains valid.
const completionName = `[a-z_][a-z0-9_]{0,62}`

var completionKey = regexp.MustCompile(`^((keyword:|function:)` + completionName + `|keyword:end-exec` +
	`|table:academy\.` + completionName + `|column:academy\.` + completionName + `\.` + completionName + `)$`)

func (o Options) valid() bool {
	if len(o.CompletionCounts) > 2048 {
		return false
	}
	for key, count := range o.CompletionCounts {
		if count == 0 || count > 1_000_000 || !completionKey.MatchString(key) {
			return false
		}
	}
	return (o.Theme == "light" || o.Theme == "dark" || o.Theme == "system") &&
		llm.ValidChoice(o.Model, o.Effort) && o.FontSize >= 12 && o.FontSize <= 22 &&
		(o.Indent == 2 || o.Indent == 4)
}

var digest = regexp.MustCompile(`^[a-f0-9]{64}$`)

// Evidence retains the latest trial per input. The history may also contain
// earlier checks of the same input, including checks of a previous draft.
func validTrial(part, input int, result, version, query string) bool {
	switch result {
	case "match", "mismatch", "error", "observed", "manual":
		return part >= 0 && part < 32 && input >= 0 && input <= 2 &&
			digest.MatchString(version) && digest.MatchString(query)
	}
	return false
}

func (e StudyEvent) valid() bool {
	if !course.ValidTime(e.At) || e.At == 0 || !digest.MatchString(e.Answer) || len(e.Detail) > 2048 ||
		len(e.Code) > 4096 || (e.Kind == "trial" || e.Kind == "comparison") && e.Code != "" {
		return false
	}
	switch e.Kind {
	case "independent", "difficult", "assisted":
		if e.StudySchedule == nil || e.StudyTrial != nil || !course.ValidTime(e.Due) {
			return false
		}
		allowed := e.Interval == 1 || e.Kind == "independent" && (e.Interval == 3 || e.Interval == 7)
		return allowed && e.Due == e.At+int64(e.Interval)*86_400_000
	case "trial":
		return e.StudySchedule == nil && e.StudyTrial != nil && e.Part != nil && e.Input != nil &&
			validTrial(*e.Part, *e.Input, e.Result, e.Version, e.Query)
	case "prediction", "observation", "comparison", "revision":
		return e.StudySchedule == nil && e.StudyTrial == nil
	}
	return false
}

func (w Work) valid(id string) bool {
	if len(w.Study) > studyLimit || len(w.Evidence) > 96 {
		return false
	}
	for i, event := range w.Study {
		if !event.valid() || i > 0 && w.Study[i-1].At <= event.At {
			return false
		}
	}
	seen := map[[2]int]bool{}
	for _, e := range w.Evidence {
		key := [2]int{e.Part, e.Input}
		if seen[key] || !validTrial(e.Part, e.Input, e.Status, e.Version, e.Query) ||
			!course.ValidTime(e.At) || e.At == 0 || !digest.MatchString(e.Answer) ||
			strings.TrimSpace(e.Skill) == "" || len(e.Skill) > 512 || len(e.Detail) > 2048 {
			return false
		}
		if len(e.Notes) > 0 {
			if e.Status != "manual" && e.Status != "mismatch" || len(e.Notes) != 1 && len(e.Notes) != 5 {
				return false
			}
			for _, note := range e.Notes {
				if strings.TrimSpace(note) == "" || len(note) > 2048 {
					return false
				}
			}
		} else if e.Status == "manual" {
			return false
		}
		seen[key] = true
	}
	if w.History == nil || len(w.History) > historyLimit ||
		len(w.Code) > course.AnswerLimit || !course.ValidTime(w.Updated) {
		return false
	}
	for _, v := range w.History {
		if !course.ValidTime(v.At) || len(v.Code) > course.AnswerLimit || len(v.Summary) > 2048 {
			return false
		}
		switch v.Kind {
		case "review":
			if v.Review == nil || !v.Review.Valid([]string{id}, false) {
				return false
			}
		case "run", "error", "save", "restore", "reset", "match", "mismatch":
			if v.Review != nil {
				return false
			}
		default:
			return false
		}
	}
	return true
}

// Only the five most recent attempts and the exact sources of retakes may be
// retained. Consume a link once, and fail if any link lacks its source grade.
func (p Progress) validAttempts(c *course.Catalog) bool {
	type source struct {
		id string
		at int64
	}
	linked := make(map[source]course.Unit)
	for _, u := range p.Units {
		if u.Kind == "retake" {
			k := source{u.From, u.AttemptAt}
			if _, exists := linked[k]; exists {
				return false
			}
			linked[k] = u
		}
	}
	for id, list := range p.Practices {
		pr, ok := c.Practice(id)
		if !ok || list == nil || len(list) > recentAttempts+len(linked) {
			return false
		}
		ids := pr.IDs()
		for i, a := range list {
			if !course.ValidTime(a.At) || a.At == 0 || (i > 0 && list[i-1].At <= a.At) ||
				!a.Review.Valid(ids, true) || course.ValidateAnswers(ids, a.Answers) != nil {
				return false
			}
			k := source{id, a.At}
			if u, ok := linked[k]; ok {
				score, focus, passed := a.Review.Remediation(pr)
				if passed || score != u.Score || !slices.Equal(focus, u.Focus) {
					return false
				}
				delete(linked, k)
			} else if i >= recentAttempts {
				return false
			}
		}
	}
	return len(linked) == 0
}
