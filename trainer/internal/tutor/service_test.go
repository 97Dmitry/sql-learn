package tutor_test

import (
	"bytes"
	"context"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/llm"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/testkit"
	"sqllearn/trainer/internal/tutor"
)

type recorder struct {
	requests []llm.Request
	text     string
}

func (r *recorder) Generate(_ context.Context, req llm.Request) (llm.Result, error) {
	r.requests = append(r.requests, req)
	return llm.Result{Model: "resolved", Effort: "high", Text: r.text}, nil
}

func setup(t *testing.T) (*tutor.Service, *profile.Store, *recorder) {
	t.Helper()
	store, err := profile.Open(t.TempDir(), testkit.Catalog(t))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { store.Close() })
	model := new(recorder)
	return tutor.New(store, model), store, model
}

const taskID = "01.01.01.01"

func checkPracticeInstructions(t *testing.T, request llm.Request) {
	t.Helper()
	var payload struct {
		Practice course.Practice `json:"practice"`
	}
	if err := json.Unmarshal(request.Payload, &payload); err != nil {
		t.Fatal(err)
	}
	p := payload.Practice
	if p.Intro != "Условия" || len(p.Tasks) != 2 ||
		p.BlockIntros[p.Tasks[0].Block] != "Проверь границу" ||
		p.BlockIntros[p.Tasks[1].Block] != "Укажи объём по 08.07" ||
		len(p.Notes) != 1 || p.Notes[0] != "Контрольный объём" {
		t.Fatal("missing or misplaced practice instructions or referenced material")
	}
}

func TestValidationBeforeDisclosure(t *testing.T) {
	service, store, model := setup(t)
	saved, err := store.Save(profile.Patch{Current: taskID})
	if err != nil {
		t.Fatal(err)
	}
	s := tutor.Submission{ID: taskID, Answers: map[string]string{taskID: "SELECT 1"}}
	if _, err := service.Review(t.Context(), s); err != profile.ErrConflict {
		t.Fatalf("stale review: %v", err)
	}
	q := tutor.LessonRequest{Kind: "lesson", Topic: "Ранжирование"}
	if _, err := service.GenerateLesson(t.Context(), q); err != profile.ErrConflict {
		t.Fatalf("stale lesson: %v", err)
	}
	s.Revision, s.ID = saved.Revision, "01.01.01"
	if _, err := service.Review(t.Context(), s); err != course.ErrAnswers {
		t.Fatalf("incomplete practice: %v", err)
	}
	s.Answers["01.01.01.02"], s.Output = "-- объяснение", "sample"
	if _, err := service.Review(t.Context(), s); err != course.ErrAnswers {
		t.Fatalf("output attached to whole practice: %v", err)
	}
	if len(model.requests) != 0 {
		t.Fatal("invalid submission reached the provider")
	}
}

func TestReviewUsesCourseAndOnlySelectedAnswers(t *testing.T) {
	service, store, model := setup(t)
	const other = "01.01.01.02"
	saved, err := store.Save(profile.Patch{Tasks: map[string]*profile.Work{
		other: {Code: "unrelated-draft", History: []profile.Version{}},
	}})
	if err != nil {
		t.Fatal(err)
	}
	s := tutor.Submission{Revision: saved.Revision, ID: taskID, Answers: map[string]string{taskID: "SELECT 12"}}
	model.text = `{"feedback":"Отзыв","next":"Чтение","scores":[],"blockers":[],
		"items":[{"id":"01.01.01.01","status":"ok","note":"Верно"}]}`
	got, err := service.Review(t.Context(), s)
	if err != nil || got.Model != "resolved" || got.Effort != "high" || len(model.requests) != 1 {
		t.Fatalf("review: %+v, %v", got, err)
	}
	request := model.requests[0]
	checkPracticeInstructions(t, request)
	if !json.Valid(request.Schema) || !bytes.Contains(request.Payload, []byte("Проверка вывода")) ||
		!bytes.Contains(request.Payload, []byte("SELECT 12")) || bytes.Contains(request.Payload, []byte("unrelated-draft")) {
		t.Fatal("wrong context or disclosure of another draft")
	}
	valid := model.text
	for _, invalid := range []string{
		valid + `{}`, strings.Replace(valid, taskID, other, 1),
		strings.Replace(valid, `"scores":[]`, `"scores":[100]`, 1),
		strings.Repeat(" ", 128<<10) + valid,
	} {
		model.text = invalid
		if _, err := service.Review(t.Context(), s); err != tutor.ErrReviewResult {
			t.Fatalf("unexpected verdict: %v", err)
		}
	}
	if store.Read().Revision != saved.Revision {
		t.Fatal("review committed a profile change")
	}
}

func TestWholePracticeUsesRubric(t *testing.T) {
	service, _, model := setup(t)
	s := tutor.Submission{ID: "01.01.01", Answers: map[string]string{taskID: "SELECT 12", "01.01.01.02": "-- объяснение"}}
	model.text = `{"feedback":"Отзыв","next":"Чтение","scores":[45,20,10,6,5],"blockers":[],
		"items":[{"id":"01.01.01.01","status":"revise","note":"Порядок"},{"id":"01.01.01.02","status":"ok","note":"Верно"}]}`
	if _, err := service.Review(t.Context(), s); err != nil {
		t.Fatal(err)
	}
	checkPracticeInstructions(t, model.requests[0])
	model.text = strings.Replace(model.text, "[45,", "[46,", 1)
	if _, err := service.Review(t.Context(), s); err != tutor.ErrReviewResult {
		t.Fatalf("invalid score: %v", err)
	}
}

func TestLessonProposalsRequireSeparateSave(t *testing.T) {
	service, store, model := setup(t)
	content := testkit.Lesson(nil)
	file, err := service.Preview(content)
	if err != nil || file.Kind != "import" || len(model.requests) != 0 {
		t.Fatalf("unexpected import: %v", err)
	}
	format := service.LessonFormat()
	if !json.Valid(format.Schema) || !json.Valid(format.Academy) || len(format.Sources) < 2 {
		t.Fatal("incomplete standalone lesson format")
	}
	raw, err := json.Marshal(content)
	if err != nil {
		t.Fatal(err)
	}
	model.text = string(raw)
	q := tutor.LessonRequest{Kind: "lesson", Topic: "Границы интервала"}
	generated, err := service.GenerateLesson(t.Context(), q)
	if err != nil || generated.Kind != "lesson" || generated.ID != file.ID || generated.Model != "resolved" {
		t.Fatalf("unexpected generated lesson: %v", err)
	}
	if parts := generated.Content.Tasks[1].Trials; len(parts) != 3 || len(parts[0].Keys) != 2 || parts[0].Keys[0] != 2 ||
		parts[1].Kind != "reason" || parts[2].Kind != "lab" {
		t.Fatal("generated lesson lost the required parts of an answer")
	}
	if !slices.Equal(generated.Content.Tasks[1].Skills, []int{1, 2}) {
		t.Fatal("generated lesson lost the links to its learning goals")
	}
	model.text = `{"id":"P05","content":` + string(raw) + `}`
	if _, err := service.GenerateLesson(t.Context(), q); err != tutor.ErrLessonResult {
		t.Fatalf("accepted model-supplied identity: %v", err)
	}
	model.text = `{}`
	if _, err := service.GenerateLesson(t.Context(), q); err == nil {
		t.Fatal("accepted an empty lesson")
	}
	if snap := store.Read(); snap.Revision != 0 || len(snap.Profile.Units) != 0 {
		t.Fatal("preview changed the profile")
	}
}

func TestOnlyLegacyLessonsCanOmitSkillsOrTrials(t *testing.T) {
	service, store, model := setup(t)
	all := len(testkit.Lesson(nil).Tasks)
	q := tutor.LessonRequest{Kind: "lesson", Topic: "Порядок товаров"}
	for _, tc := range []struct {
		skills, trials int
		legacy         bool
	}{
		{1, 0, false}, {0, 1, false}, {0, all, false},
		{all, 0, true}, {all, 1, false}, {all, all, true},
	} {
		content := testkit.Lesson(nil)
		for i := range tc.skills {
			content.Tasks[i].Skills = nil
		}
		for i := range tc.trials {
			content.Tasks[i].Trials = nil
		}
		raw, err := json.Marshal(content)
		if err != nil {
			t.Fatal(err)
		}
		model.text = string(raw)
		if _, err := service.GenerateLesson(t.Context(), q); err != tutor.ErrLessonResult {
			t.Fatalf("expected generation to fail for %+v, got %v", tc, err)
		}
		_, err = service.Preview(content)
		if (err == nil) != tc.legacy {
			t.Fatalf("unexpected preview result for %+v: %v", tc, err)
		}
	}
	if store.Read().Revision != 0 {
		t.Fatal("lesson proposal changed the profile")
	}
}
