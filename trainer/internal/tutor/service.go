// Package tutor prepares model requests from a consistent snapshot of the
// learner's work and validates the response. Only a later save changes progress.
package tutor

import (
	"context"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/llm"
	"sqllearn/trainer/internal/profile"
)

// Materials is read-only. The profile and catalog must refer to the same revision.
type Materials interface {
	Material() (profile.Snapshot, *course.Catalog)
}

// Generator performs one explicitly requested operation. It receives only the
// selected material, never a profile or a path to the learner's data.
type Generator interface {
	Generate(context.Context, llm.Request) (llm.Result, error)
}

type Service struct {
	source Materials
	model  Generator
}

func New(source Materials, model Generator) *Service {
	return &Service{source: source, model: model}
}

// Check before creating a payload: another tab may have imported a lesson
// with the same ID but different conditions or different personal answers.
func (s *Service) material(revision uint64) (profile.Progress, *course.Catalog, error) {
	snap, catalog := s.source.Material()
	if revision != snap.Revision {
		return profile.Progress{}, nil, profile.ErrConflict
	}
	return snap.Profile, catalog, nil
}
