// Package profile stores local progress. A revision always identifies both
// the learner's answers and the set of exercises to which they belong.
package profile

import (
	"maps"

	"sqllearn/trainer/internal/course"
)

const currentFormat = 2

type Options struct {
	Theme            string            `json:"theme"`
	FontSize         int               `json:"fontSize"`
	Wrap             bool              `json:"wrap"`
	Suggest          bool              `json:"suggest"`
	Indent           int               `json:"indent"`
	Model            string            `json:"model"`
	Effort           string            `json:"effort"`
	CompletionCounts map[string]uint32 `json:"completionCounts,omitempty"`
}

type Version struct {
	At      int64           `json:"at"`
	Code    string          `json:"code"`
	Kind    string          `json:"kind"`
	Summary string          `json:"summary,omitempty"`
	Review  *course.Verdict `json:"review,omitempty"`
}

// Evidence describes a trial, never a grade or a submitted answer.
type Evidence struct {
	Part     int      `json:"part"`
	Input    int      `json:"input"`
	Skill    string   `json:"skill"`
	Version  string   `json:"version"`
	Answer   string   `json:"answer"`
	Query    string   `json:"query"`
	At       int64    `json:"at"`
	Status   string   `json:"status"`
	Detail   string   `json:"detail"`
	Separate bool     `json:"separate,omitempty"`
	Notes    []string `json:"notes,omitempty"`
}

// StudyEvent records a learner's activity against the answer at that time.
// The optional groups are flat in the browser's JSON and travel as a unit.
type StudyEvent struct {
	At     int64  `json:"at"`
	Kind   string `json:"kind"`
	Answer string `json:"answer"`
	Detail string `json:"detail"`
	Code   string `json:"code,omitempty"`
	*StudySchedule
	*StudyTrial
}

type StudySchedule struct {
	Interval int   `json:"interval"`
	Due      int64 `json:"due"`
}

type StudyTrial struct {
	Input    *int   `json:"input"` // Zero is a valid index for both fields.
	Part     *int   `json:"part"`
	Result   string `json:"result"`
	Version  string `json:"version"`
	Query    string `json:"query"`
	Separate bool   `json:"separate,omitempty"`
}

type Work struct {
	Study    []StudyEvent `json:"study,omitempty"`
	Evidence []Evidence   `json:"evidence,omitempty"`
	Code     string       `json:"code"`
	Updated  int64        `json:"updated"`
	Star     bool         `json:"star"`
	Done     bool         `json:"done"`
	History  []Version    `json:"history"`
}

type Assessment struct {
	At      int64             `json:"at"`
	Answers map[string]string `json:"answers"`
	Review  course.Verdict    `json:"review"`
}

type Progress struct {
	Learning  *Learning               `json:"learning,omitempty"`
	Format    int                     `json:"format"`
	Current   string                  `json:"current"`
	Settings  Options                 `json:"settings"`
	Read      map[string]bool         `json:"read"`
	Tasks     map[string]Work         `json:"tasks"`
	Practices map[string][]Assessment `json:"practices"`
	Units     []course.Unit           `json:"units,omitempty"`
}

type Snapshot struct {
	Revision uint64   `json:"revision"`
	Profile  Progress `json:"profile"`
}

// Changes are merged only against the revision the browser actually edited.
// A nil value deletes that entry. Replace is used only for an import or full reset.
type Patch struct {
	Learning  *Learning               `json:"learning,omitempty"`
	Revision  uint64                  `json:"revision"`
	Current   string                  `json:"current,omitempty"`
	Settings  *Options                `json:"settings,omitempty"`
	Read      map[string]bool         `json:"read,omitempty"`
	Tasks     map[string]*Work        `json:"tasks,omitempty"`
	Practices map[string][]Assessment `json:"practices,omitempty"`
	Replace   *Progress               `json:"replace,omitempty"`
}

func NewProgress() Progress {
	return Progress{
		Format: currentFormat, Current: "warmup",
		Settings: Options{Theme: "light", FontSize: 15, Wrap: true, Suggest: true, Indent: 4},
		Read:     map[string]bool{}, Tasks: map[string]Work{}, Practices: map[string][]Assessment{},
	}
}

func (p Progress) apply(d Patch) Progress {
	if d.Replace != nil {
		return *d.Replace
	}
	if d.Current != "" {
		p.Current = d.Current
	}
	if d.Learning != nil {
		p.Learning = d.Learning
	}
	if d.Settings != nil {
		p.Settings = *d.Settings
	}
	p.Read, p.Tasks, p.Practices = maps.Clone(p.Read), maps.Clone(p.Tasks), maps.Clone(p.Practices)
	for k, done := range d.Read {
		if done {
			p.Read[k] = true
		} else {
			delete(p.Read, k)
		}
	}
	for k, v := range d.Tasks {
		if v == nil {
			delete(p.Tasks, k)
		} else {
			p.Tasks[k] = *v
		}
	}
	for k, v := range d.Practices {
		if v == nil {
			delete(p.Practices, k)
		} else {
			p.Practices[k] = v
		}
	}
	return p
}
