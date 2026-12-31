// Package llm defines model selection and the input and output of a single
// structured generation. No CLI, accounts or course content live here.
package llm

import (
	"errors"
	"regexp"
)

// Request keeps instructions separate from untrusted JSON (Payload). A model
// or effort left blank is resolved against the current provider catalog.
type Request struct {
	Model, Effort      string
	Role, Instructions string
	Schema, Payload    []byte
}

// Result records the actual selection, including resolved defaults.
type Result struct {
	Text, Model, Effort string
}

type Effort struct {
	Effort      string `json:"reasoningEffort"`
	Description string `json:"description"`
}

type Model struct {
	ID            string   `json:"model"`
	Name          string   `json:"displayName"`
	Description   string   `json:"description"`
	Default       bool     `json:"isDefault"`
	Hidden        bool     `json:"hidden,omitempty"`
	DefaultEffort string   `json:"defaultReasoningEffort"`
	Efforts       []Effort `json:"supportedReasoningEfforts"`
}

var (
	ErrSelection = errors.New("Выбранная модель или глубина рассуждения недоступна. Обнови список в настройках Codex.")
	modelName    = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_./:+-]{0,149}$`)
	effortName   = regexp.MustCompile(`^[a-z][a-z0-9_-]{0,39}$`)
)

// ValidChoice checks stored metadata offline. A model that has since been
// retired must not prevent a learner from opening their profile.
func ValidChoice(model, effort string) bool {
	return (model == "" || modelName.MatchString(model)) && (effort == "" || effortName.MatchString(effort))
}

// Available retains provider order and includes only visible, selectable
// models. A default effort is meaningful only if explicitly supported.
func Available(models []Model) []Model {
	var available []Model
	ids := make(map[string]bool)
	for _, m := range models {
		if m.Hidden || ids[m.ID] || !modelName.MatchString(m.ID) {
			continue
		}
		ids[m.ID] = true
		if m.Name == "" {
			m.Name = m.ID
		}
		seen := make(map[string]bool)
		opts := make([]Effort, 0, len(m.Efforts))
		for _, option := range m.Efforts {
			if effortName.MatchString(option.Effort) && !seen[option.Effort] {
				seen[option.Effort] = true
				opts = append(opts, option)
			}
		}
		m.Efforts = opts
		if !seen[m.DefaultEffort] {
			m.DefaultEffort = ""
		}
		available = append(available, m)
	}
	return available
}

// Resolve requires an exact match for an explicit preference. Never silently
// send a request to a different model.
func Resolve(models []Model, model, effort string) (string, string, error) {
	if len(models) == 0 {
		return "", "", ErrSelection
	}
	chosen := models[0]
	for _, m := range models {
		if model == m.ID || (model == "" && m.Default) {
			chosen = m
			break
		}
	}
	if model != "" && model != chosen.ID {
		return "", "", ErrSelection
	}
	if effort == "" {
		return chosen.ID, chosen.DefaultEffort, nil
	}
	for _, e := range chosen.Efforts {
		if e.Effort == effort {
			return chosen.ID, effort, nil
		}
	}
	return "", "", ErrSelection
}
