package tutor

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"slices"
	"strings"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/llm"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/strictjson"
)

//go:embed lesson.schema.json
var lessonSchema []byte

// LessonRequest selects a new topic or one exact past attempt. A retake
// includes the learner's answers only with explicit Share consent.
type LessonRequest struct {
	Revision  uint64 `json:"revision"`
	Kind      string `json:"kind"`
	Topic     string `json:"topic"`
	From      string `json:"from"`
	AttemptAt int64  `json:"attemptAt"`
	Share     bool   `json:"share"`
	Model     string `json:"model"`
	Effort    string `json:"effort"`
}

//go:embed prompts/author.txt
var author string

var ErrLessonResult = errors.New("Ответ Codex не соответствует формату урока. Профиль не изменён.")

// LessonError describes a correctable input or content error. Its text is
// safe to show to the learner; raw generator or filesystem errors are not.
type LessonError string

func (e LessonError) Error() string { return string(e) }

// Format describes the standalone file accepted by Preview. It deliberately
// leaves out local identifiers, timestamps, assessments and review history.
type Format struct {
	Schema       json.RawMessage `json:"schema"`
	Sources      []string        `json:"sources"`
	Academy      json.RawMessage `json:"academy"`
	Instructions string          `json:"instructions"`
}

func (s *Service) LessonFormat() Format {
	_, catalog := s.source.Material()
	return Format{
		Schema: lessonSchema, Sources: catalog.Sources(), Academy: catalog.Schema(),
		Instructions: author + " Для самостоятельного файла все targets пустые. Верни только объект урока, без обёртки.",
	}
}

// Preview validates a local import without invoking the model.
func (s *Service) Preview(content course.Content) (course.Unit, error) {
	snap, catalog := s.source.Material()
	unit := course.NextUnit(snap.Profile.Units, "import")
	if unit.ID == "" {
		return course.Unit{}, LessonError("В профиле уже 100 личных уроков.")
	}
	unit.Content = content
	return checkedLesson(unit, catalog)
}

// GenerateLesson returns an uncommitted proposal. Only an old import or
// profile may omit per-task skill links or descriptions of answer parts.
func (s *Service) GenerateLesson(ctx context.Context, q LessonRequest) (course.Unit, error) {
	p, c, err := s.material(q.Revision)
	if err != nil {
		return course.Unit{}, err
	}
	unit, job, err := q.prepare(p, c)
	if err != nil {
		return course.Unit{}, err
	}
	result, err := s.model.Generate(ctx, job)
	if err != nil {
		return course.Unit{}, err
	}
	unit.Model, unit.Effort = result.Model, result.Effort
	if len(result.Text) > course.ContentLimit || strictjson.Decode(strings.NewReader(result.Text), &unit.Content) != nil ||
		slices.ContainsFunc(unit.Content.Tasks, func(t course.Exercise) bool { return t.Trials == nil || t.Skills == nil }) {
		return course.Unit{}, ErrLessonResult
	}
	return checkedLesson(unit, c)
}

func checkedLesson(unit course.Unit, c *course.Catalog) (course.Unit, error) {
	if err := unit.Validate(c); err != nil {
		return course.Unit{}, LessonError("Урок не добавлен: " + err.Error() + ".")
	}
	return unit, nil
}

func (q LessonRequest) prepare(p profile.Progress, c *course.Catalog) (course.Unit, llm.Request, error) {
	u := course.NextUnit(p.Units, q.Kind)
	if u.ID == "" {
		return u, llm.Request{}, LessonError("В профиле уже 100 личных уроков.")
	}
	if !llm.ValidChoice(q.Model, q.Effort) {
		return u, llm.Request{}, llm.ErrSelection
	}
	input := map[string]any{"topic": q.Topic, "academy": c.Schema(), "sources": c.Sources()}
	mode := "Составь новый урок на тему из поля topic. В focus перечисли навыки, которые студент освоит. Все targets пустые."
	switch q.Kind {
	case "lesson":
		if len(q.Topic) > 2000 || strings.TrimSpace(q.Topic) == "" || q.From != "" || q.AttemptAt != 0 || q.Share {
			return u, llm.Request{}, LessonError("Укажи тему нового урока. Максимальная длина текста в UTF-8 составляет 2000 байт.")
		}
	case "retake":
		pr, ok := c.Practice(q.From)
		i := slices.IndexFunc(p.Practices[q.From], func(a profile.Assessment) bool { return a.At == q.AttemptAt })
		if !ok || i < 0 || q.Topic != "" {
			return u, llm.Request{}, LessonError("Эта попытка недоступна. Обнови страницу.")
		}
		a := p.Practices[q.From][i]
		u.From, u.AttemptAt = pr.ID, a.At
		var pass bool
		u.Score, u.Focus, pass = a.Review.Remediation(pr)
		if pass {
			return u, llm.Request{}, LessonError("Эта попытка уже зачтена.")
		}
		input["practice"], input["feedback"], input["targetNumbers"] = pr, a.Review, u.Focus
		if q.Share {
			input["answers"] = a.Answers
		}
		mode = `Подготовь персональную пересдачу практики из поля practice по отзыву из feedback. В focus перечисли навыки для повторения. В лекции объясни причины ошибок, не раскрывая решения прежних задач. Сохрани уровень сложности, набор тем и проверяемые навыки. Измени условия и подбери другие сочетания пограничных случаев. Для каждой задачи укажи targets: только относящиеся к ней номера из targetNumbers или пустой список. Все номера targetNumbers должны встретиться хотя бы один раз. Не копируй прежние формулировки.`
	default:
		return u, llm.Request{}, LessonError("Неизвестный вид урока.")
	}
	payload, err := json.Marshal(input)
	return u, llm.Request{Role: author, Instructions: mode, Schema: lessonSchema, Payload: payload, Model: q.Model, Effort: q.Effort}, err
}
