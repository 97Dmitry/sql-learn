package tutor

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"strings"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/llm"
	"sqllearn/trainer/internal/strictjson"
)

//go:embed review.schema.json
var reviewSchema []byte

// Submission identifies either a single exercise or an entire practice.
// Only an individual exercise can include a sample of the query output.
type Submission struct {
	Revision uint64            `json:"revision"`
	ID       string            `json:"id"`
	Answers  map[string]string `json:"answers"`
	Output   string            `json:"output"`
	Model    string            `json:"model"`
	Effort   string            `json:"effort"`
}

//go:embed prompts/teacher.txt
var teacher string

var ErrReviewResult = errors.New("ответ Codex не прошёл проверку формата. Оценка не сохранена")

// Review uses the same set of exercise IDs to request and verify the grade.
func (s *Service) Review(ctx context.Context, sub Submission) (course.Verdict, error) {
	_, catalog, err := s.material(sub.Revision)
	if err != nil {
		return course.Verdict{}, err
	}
	plan, err := sub.prepare(catalog)
	if err != nil {
		return course.Verdict{}, err
	}
	out, err := s.model.Generate(ctx, plan.request)
	if err != nil {
		return course.Verdict{}, err
	}
	var result course.Verdict
	if len(out.Text) > 128<<10 || strictjson.Decode(strings.NewReader(out.Text), &result) != nil || !result.Valid(plan.ids, plan.full) {
		return course.Verdict{}, ErrReviewResult
	}
	result.Model, result.Effort = out.Model, out.Effort
	return result, nil
}

type reviewPlan struct {
	request llm.Request
	ids     []string
	full    bool
}

// Use the saved catalog, never conditions submitted by the review form.
func (s Submission) prepare(c *course.Catalog) (reviewPlan, error) {
	p, full := c.Practice(s.ID)
	ids := []string{s.ID}
	mode := `Проверь только одну задачу с указанным ID в answers, по остальным дан только контекст. В items одна запись с этим ID. scores = []. Не выдавай процента и не решай вопрос о зачёте всей практики.`
	if full {
		ids = p.IDs()
		mode = `Оцени всю практику за одну попытку. В items ровно одна запись на каждый ID из answers. scores = пять целых баллов по категориям рубрики (максимумы 45,20,15,10,10 в этом порядке). Объясни снятые баллы в feedback. В blockers укажи все критические дефекты, даже при сумме >=70. Для непроверяемого обязательного требования укажи unclear, опиши недостающие доказательства.`
	} else {
		p, _ = c.ForTask(s.ID)
	}
	if p.ID == "" || len(s.Output) > 8192 || (full && s.Output != "") {
		return reviewPlan{}, course.ErrAnswers
	}
	if err := course.ValidateAnswers(ids, s.Answers); err != nil {
		return reviewPlan{}, err
	}
	if !llm.ValidChoice(s.Model, s.Effort) {
		return reviewPlan{}, llm.ErrSelection
	}
	payload, err := json.Marshal(map[string]any{
		"practice": p, "rubric": c.Rubric(), "academy": c.Schema(),
		"student": map[string]any{"id": s.ID, "answers": s.Answers, "output": s.Output},
	})
	return reviewPlan{
		ids: ids, full: full,
		request: llm.Request{
			Model: s.Model, Effort: s.Effort, Role: teacher,
			Instructions: mode, Schema: reviewSchema, Payload: payload,
		},
	}, err
}
