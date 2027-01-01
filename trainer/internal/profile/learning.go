package profile

import (
	"regexp"
	"strings"

	"sqllearn/trainer/internal/course"
)

// Learning is optional in format 2. A project is personal work, never an
// assessment. Text from an import is retained as data and never executed.
type Learning struct {
	Goal     *LearningGoal          `json:"goal,omitempty"`
	Project  string                 `json:"project,omitempty"`
	Stage    string                 `json:"stage,omitempty"`
	Projects map[string]ProjectWork `json:"projects,omitempty"`
}

type LearningGoal struct {
	Kind string `json:"kind"`
	ID   string `json:"id"`
}

type ProjectWork struct {
	Stage         string                  `json:"stage"`
	Tasks         map[string]ProjectDraft `json:"tasks"`
	Answers       map[string]string       `json:"answers,omitempty"`
	Defense       string                  `json:"defense,omitempty"`
	Defended      int64                   `json:"defended,omitempty"`
	DefenseStages []string                `json:"defenseStages,omitempty"`
}

type ProjectDraft struct {
	Code     string           `json:"code"`
	Note     string           `json:"note"`
	Updated  int64            `json:"updated"`
	Versions []ProjectVersion `json:"versions"`
	Done     int64            `json:"done,omitempty"`
}

type ProjectVersion struct {
	At       int64             `json:"at"`
	Code     string            `json:"code"`
	Note     string            `json:"note"`
	Evidence []ProjectEvidence `json:"evidence"`
}

type ProjectEvidence struct {
	Kind string `json:"kind"`
	Text string `json:"text"`
}

const (
	projectAnswerLimit   = 256
	projectMetricLimit   = 64
	projectNoteLimit     = 16 << 10
	projectEvidenceLimit = 32
	projectTextLimit     = 1 << 20
	projectJournalLimit  = 8 << 20
)

const twoDigits = `(?:0[1-9]|[1-9][0-9])`

var (
	moduleGoal = regexp.MustCompile(`^(?:` + twoDigits + `|P)$`)
	skillGoal  = regexp.MustCompile(`^(?:` + twoDigits + `\.` + twoDigits + `|P(?:` + twoDigits + `|100))\.` + twoDigits + `$`)
	projectKey = regexp.MustCompile(`^[a-z][a-z0-9-]{0,62}$`)
)

func projectID(s string) bool {
	return projectKey.MatchString(s) && s != "constructor" && s != "prototype"
}

// Keep well-formed old keys so a renamed project cannot make an entire
// profile unreadable. The browser resolves goals against the current bundle,
// including personal lessons, and drops obsolete navigation and defense marks.
func (l *Learning) valid() bool {
	if l == nil {
		return true
	}
	if g := l.Goal; g != nil {
		switch g.Kind {
		case "module":
			if !moduleGoal.MatchString(g.ID) {
				return false
			}
		case "skill":
			if !skillGoal.MatchString(g.ID) {
				return false
			}
		case "project":
			if !projectID(g.ID) {
				return false
			}
		default:
			return false
		}
	}
	if l.Project != "" && !projectID(l.Project) || l.Stage != "" && (l.Project == "" || !projectID(l.Stage)) {
		return false
	}
	if active, ok := l.Projects[l.Project]; ok && l.Stage != "" && active.Stage != l.Stage {
		return false
	}
	for id, work := range l.Projects {
		if !projectID(id) || !work.valid() {
			return false
		}
	}
	return true
}

func (w ProjectWork) valid() bool {
	if !projectID(w.Stage) || w.Tasks == nil || !course.ValidTime(w.Defended) || len(w.Defense) > course.AnswerLimit {
		return false
	}
	if len(w.Answers) > projectMetricLimit {
		return false
	}
	for metric, text := range w.Answers {
		if !projectID(metric) || len(text) > projectAnswerLimit {
			return false
		}
	}
	for key, draft := range w.Tasks {
		if !projectID(key) || !draft.valid() {
			return false
		}
	}
	if w.Defended == 0 {
		return len(w.DefenseStages) == 0
	}
	// Older drafts may outlive their stages. The browser also compares the
	// submitted list to the project in the installed course.
	seen := map[string]bool{}
	for _, id := range w.DefenseStages {
		if seen[id] || w.Tasks[id].Done == 0 || w.Tasks[id].Done > w.Defended {
			return false
		}
		seen[id] = true
	}
	return len(seen) > 0 && (w.Stage == "defense" || seen[w.Stage]) && strings.TrimSpace(w.Defense) != ""
}

func (d ProjectDraft) valid() bool {
	if d.Versions == nil || len(d.Versions) > historyLimit || !course.ValidTime(d.Updated) ||
		len(d.Code) > course.AnswerLimit || len(d.Note) > projectNoteLimit || !course.ValidTime(d.Done) {
		return false
	}
	for i, v := range d.Versions {
		if v.At == 0 || !course.ValidTime(v.At) || v.At > d.Updated || i > 0 && d.Versions[i-1].At <= v.At ||
			len(v.Code) > course.AnswerLimit || len(v.Note) > projectNoteLimit ||
			v.Evidence == nil || len(v.Evidence) > projectEvidenceLimit {
			return false
		}
		for _, item := range v.Evidence {
			if !item.valid() {
				return false
			}
		}
	}
	if d.Done == 0 {
		return true
	}
	if len(d.Versions) == 0 || d.Done < d.Updated || strings.TrimSpace(d.Code) == "" && strings.TrimSpace(d.Note) == "" {
		return false
	}
	current := d.Versions[0]
	return current.Code == d.Code && current.Note == d.Note && len(current.Evidence) > 0
}

func (e ProjectEvidence) valid() bool {
	limit := projectTextLimit
	switch e.Kind {
	case "comparison", "diagram", "variant", "steps", "plan", "postgres", "observation", "check":
	case "journal":
		limit = projectJournalLimit
	default:
		return false
	}
	return len(e.Text) <= limit && strings.TrimSpace(e.Text) != ""
}
