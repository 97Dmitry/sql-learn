// Package profile stores local progress. A revision always identifies both
// the learner's answers and the set of exercises to which they belong.
package profile

import (
	"maps"
	"slices"
	"strings"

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

type Work struct {
	Code    string    `json:"code"`
	Updated int64     `json:"updated"`
	Star    bool      `json:"star"`
	Done    bool      `json:"done"`
	History []Version `json:"history"`
}

type Assessment struct {
	At      int64             `json:"at"`
	Answers map[string]string `json:"answers"`
	Review  course.Verdict    `json:"review"`
}

type Progress struct {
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

// Module 01 was rewritten in format 2. Some IDs still exist but now refer
// to different problems. Preserve independent work, including personal lessons.
// Clone only the containers we edit: an import may still alias a live snapshot.
func (p Progress) upgrade() Progress {
	if p.Format != 1 {
		return p
	}
	p.Format = currentFormat
	if strings.HasPrefix(p.Current, "01.") {
		p.Current = "warmup"
	}
	p.Read = maps.Clone(p.Read)
	maps.DeleteFunc(p.Read, func(path string, _ bool) bool { return strings.HasPrefix(path, "course/module-01/") })
	p.Tasks = maps.Clone(p.Tasks)
	maps.DeleteFunc(p.Tasks, func(id string, _ Work) bool { return strings.HasPrefix(id, "01.") })
	p.Practices = maps.Clone(p.Practices)
	maps.DeleteFunc(p.Practices, func(id string, _ []Assessment) bool { return strings.HasPrefix(id, "01.") })
	p.Units = slices.Clone(p.Units)
	for i := range p.Units {
		u := &p.Units[i]
		if u.Kind != "retake" || !strings.HasPrefix(u.From, "01.") {
			continue
		}
		// Same rule as a reset: keep the lesson, detach the obsolete assessment.
		u.Kind, u.From, u.AttemptAt, u.Score, u.Focus = "lesson", "", 0, 0, nil
		u.Content.Tasks = slices.Clone(u.Content.Tasks)
		for j := range u.Content.Tasks {
			u.Content.Tasks[j].Targets = []int{}
		}
	}
	return p
}

func (p Progress) apply(d Patch) Progress {
	if d.Replace != nil {
		return d.Replace.upgrade()
	}
	if d.Current != "" {
		p.Current = d.Current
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
