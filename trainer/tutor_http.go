package main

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

func (s *server) preview(w http.ResponseWriter, r *http.Request) {
	var content course.Content
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, course.ContentLimit), &content) != nil {
		problem(w, 400, "Нужен один JSON-объект урока до 192 КиБ, без полей профиля.")
		return
	}
	unit, err := s.tutor.Preview(content)
	if err != nil {
		status, message := reviewError(err)
		problem(w, status, message)
		return
	}
	reply(w, 200, unit)
}

func (s *server) generateLesson(w http.ResponseWriter, r *http.Request) {
	var q tutor.LessonRequest
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, 12<<10), &q) != nil {
		problem(w, 400, "Проверь параметры урока.")
		return
	}
	unit, err := s.tutor.GenerateLesson(r.Context(), q)
	if err != nil {
		status, message := reviewError(err)
		problem(w, status, message)
		return
	}
	reply(w, 200, unit)
}

func (s *server) review(w http.ResponseWriter, r *http.Request) {
	var sub tutor.Submission
	if strictjson.Decode(http.MaxBytesReader(w, r.Body, 512<<10), &sub) != nil {
		problem(w, 400, "Проверьте формат и размер сдачи.")
		return
	}

	result, err := s.tutor.Review(r.Context(), sub)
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
		return 400, "Укажите решение для каждого выбранного задания."
	case course.ErrSubmissionSize:
		return 413, "Сдача слишком велика: до 64 КиБ на ответ и 180 КиБ на практику."
	case codex.ErrLogin, codex.ErrHome:
		return 503, err.Error()
	case codex.ErrBusy:
		return 409, err.Error()
	case llm.ErrSelection:
		return 422, err.Error()
	case tutor.ErrReviewResult, tutor.ErrLessonResult, codex.ErrLoginAction, codex.ErrUnknown:
		return 502, err.Error()
	case context.DeadlineExceeded, context.Canceled:
		return 504, "Проверка отменена или превысила пять минут."
	default:
		return 502, codex.ErrUnavailable.Error()
	}
}
