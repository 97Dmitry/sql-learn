package course

import "errors"

const (
	AnswerLimit     = 64 << 10
	submissionLimit = 180 << 10
)

var (
	ErrAnswers        = errors.New("неверный набор ответов")
	ErrSubmissionSize = errors.New("размер работы превышает 180 КиБ")
)

// ValidateAnswers enforces the same limits for a new submission and an
// imported assessment. IDs come from the catalog, never from the answer map.
func ValidateAnswers(ids []string, answers map[string]string) error {
	if len(ids) == 0 || len(ids) != len(answers) {
		return ErrAnswers
	}
	total := 0
	for _, id := range ids {
		if !filled(answers[id], AnswerLimit) {
			return ErrAnswers
		}
		total += len(answers[id])
	}
	if total > submissionLimit {
		return ErrSubmissionSize
	}
	return nil
}
