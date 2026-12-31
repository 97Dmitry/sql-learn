package httpapi

import (
	"context"
	"net/http"

	"sqllearn/trainer/internal/codex"
	"sqllearn/trainer/internal/course"
	"sqllearn/trainer/internal/llm"
	"sqllearn/trainer/internal/profile"
	"sqllearn/trainer/internal/strictjson"
	"sqllearn/trainer/internal/tutor"
)

const staleMaterial = "Профиль изменился в другой вкладке. Ничего не отправлено в Codex. Сохрани копию своих изменений и обнови страницу."

func (api API) preview(w http.ResponseWriter, r *http.Request) {
	var content course.Content
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, course.ContentLimit), &content) != nil {
		problem(w, 400, "Нужен один JSON-объект урока до 192 КиБ, без полей профиля.")
		return
	}
	unit, err := api.Tutor.Preview(content)
	respond(w, unit, err)
}

func (api API) generateLesson(w http.ResponseWriter, r *http.Request) {
	var q tutor.LessonRequest
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, 12<<10), &q) != nil {
		problem(w, 400, "Проверь параметры урока.")
		return
	}
	unit, err := api.Tutor.GenerateLesson(r.Context(), q)
	respond(w, unit, err)
}

func (api API) review(w http.ResponseWriter, r *http.Request) {
	var sub tutor.Submission
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, 512<<10), &sub) != nil {
		problem(w, 400, "Проверь формат и размер работы.")
		return
	}

	result, err := api.Tutor.Review(r.Context(), sub)
	respond(w, result, err)
}

func (api API) account(action string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		state, err := api.Codex.Account(r.Context(), action)
		respond(w, state, err)
	}
}

// Only known domain and provider errors can supply a user-facing message.
// Other errors can contain private paths, credentials or process output.
func respond(w http.ResponseWriter, result any, err error) {
	if err != nil {
		status, message := reviewError(err)
		problem(w, status, message)
		return
	}
	reply(w, 200, result)
}

func reviewError(err error) (int, string) {
	if reason, ok := err.(tutor.LessonError); ok {
		return 422, reason.Error()
	}
	switch err {
	case profile.ErrConflict:
		return http.StatusConflict, staleMaterial
	case course.ErrAnswers:
		return 400, "Введи решение для каждого выбранного задания."
	case course.ErrSubmissionSize:
		return 413, "Сократи текст. На один ответ отводится до 64 КиБ, на всю практику до 180 КиБ."
	case codex.ErrLogin, codex.ErrHome:
		return 503, err.Error()
	case codex.ErrBusy:
		return 409, err.Error()
	case llm.ErrSelection:
		return 422, err.Error()
	case tutor.ErrReviewResult, tutor.ErrLessonResult, codex.ErrLoginAction, codex.ErrUnknown:
		return 502, err.Error()
	case context.DeadlineExceeded, context.Canceled:
		return 504, "Запрос отменён или не завершился за пять минут."
	default:
		return 502, codex.ErrUnavailable.Error()
	}
}
