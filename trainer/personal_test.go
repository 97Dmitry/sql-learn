package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
)

// This data exists only in the test binary. A retake deliberately has
// different tasks so that the duplicate check is exercised as well.
func fixtureLesson(targets []int) lessonContent {
	title := "Тренировка: границы цены"
	if len(targets) != 0 {
		title = "Повторение: порядок и равные цены"
	}
	l := lessonContent{
		Title: title, Objective: "Различать открытые и закрытые границы интервала.",
		Prerequisites: "Литералы, имена столбцов и сортировка.",
		Focus:         []string{"Граница отбора", "Порядок при равенстве"},
		Reading:       []string{"sql-select", "queries-order"},
		Context:       "Каталог товаров учебного магазина. Рассматриваем все товары, включая архивные.",
		Questions:     []string{"Как задать границу?", "Что происходит при равенстве?", "Как влияет NULL?"},
		Rules:         []string{"Имена столбцов сохраняются.", "Порядок строк воспроизводим."},
		Blockers:      []string{"Потеря равных строк.", "Подмена границы диапазона."},
	}
	for i, section := range []string{"Равенство на границе", "Различение равных цен"} {
		l.Sections = append(l.Sections, lessonSection{
			Title: section, Body: strings.Repeat("В проверочном примере граница совпадает с одним из значений. ", 6),
			SQL: fmt.Sprintf("SELECT %d AS boundary;", i+1), Expected: "Одна строка с границей диапазона.",
			Pitfall: "Условие без равенства меняет набор данных на границе.",
		})
	}
	for i, b := range "AAABBBCCCDDE" {
		t := exerciseSpec{string(b), fmt.Sprintf("%s. Покажи product_id и price для цен от %d включительно по возрастанию цены и номера товара.", title, i+1), []string{"products"}, []int{}}
		for j, n := range targets {
			if j%12 == i {
				t.Targets = append(t.Targets, n)
			}
		}
		l.Tasks = append(l.Tasks, t)
	}
	return l
}

func fixtureTurn(raw []byte) string {
	var request struct {
		Input         []struct{ Text string }
		Model, Effort string
		OutputSchema  json.RawMessage
	}
	var data struct {
		Practice      practice
		Student       submission
		Topic         string
		TargetNumbers []int
		Answers       map[string]string
		Feedback      verdict
	}
	if json.Unmarshal(raw, &request) != nil || len(request.Input) != 1 || json.Unmarshal([]byte(request.Input[0].Text), &data) != nil ||
		request.Model != "advanced" || request.Effort != "high" {
		return "invalid fixture parameters"
	}
	if data.Student.ID == "" {
		if !bytes.Contains(request.OutputSchema, []byte(`"sections"`)) || (data.Topic == "" &&
			(!slices.Equal(data.TargetNumbers, []int{1, 3}) || data.Answers != nil || len(data.Feedback.Blockers) == 0)) {
			return "invalid retake parameters"
		}
		content, _ := json.Marshal(fixtureLesson(data.TargetNumbers))
		return string(content)
	}
	if data.Practice.Lesson == "" || len(data.Practice.Tasks) < 12 || !bytes.Contains(request.OutputSchema, []byte(`"scores"`)) {
		return "incomplete course context"
	}
	v := verdict{Feedback: "Проверка учебной версии", Next: "Сверьте границы диапазона.", Scores: []int{}, Blockers: []string{}}
	full := data.Practice.ID == data.Student.ID
	failed := !strings.HasPrefix(data.Practice.ID, "P")
	if full {
		v.Scores = []int{40, 18, 10, 8, 9}
		if failed {
			v.Blockers = []string{"Ошибка при одинаковых ценах"}
		}
	}
	for _, t := range data.Practice.Tasks {
		if !full && t.ID != data.Student.ID {
			continue
		}
		if strings.TrimSpace(data.Student.Answers[t.ID]) == "" {
			return "missing answer"
		}
		item := reviewItem{t.ID, "ok", "Контракт соблюдён."}
		if failed && (!full || t.Number == 1 || t.Number == 3) {
			item.Status, item.Note = "revise", "Проверьте случай равных значений."
		}
		v.Items = append(v.Items, item)
	}
	answer, _ := json.Marshal(v)
	return string(answer)
}

func personalCatalog(t *testing.T) *catalog {
	t.Helper()
	c := testCatalog(t)
	c.sources = []string{"queries-order", "sql-select"}
	return c
}

func TestPersonalValidation(t *testing.T) {
	c := personalCatalog(t)
	u := nextUnit(fresh(), "lesson")
	u.Content = fixtureLesson(nil)
	if err := u.validate(c); err != nil {
		t.Fatal(err)
	}
	for kind, breakIt := range map[string]func(*unit){
		"path":               func(x *unit) { x.ID = "../" },
		"table":              func(x *unit) { x.Content.Tasks[0].Tables = []string{"pg_authid"} },
		"duplicate":          func(x *unit) { x.Content.Tasks[0].Text = strings.ToLower(x.Content.Tasks[1].Text) + "!" },
		"missing block":      func(x *unit) { x.Content.Tasks[11].Block = "D" },
		"answer link":        func(x *unit) { x.Content.Context += " [go](https://example.org)" },
		"source URL":         func(x *unit) { x.Content.Reading[0] = "//example.org" },
		"script":             func(x *unit) { x.Content.Sections[0].SQL = "SELECT 1; DELETE FROM t;" },
		"cte":                func(x *unit) { x.Content.Sections[0].SQL = "WITH x AS (delete FROM t RETURNING *) SELECT * FROM x" },
		"non-existent error": func(x *unit) { x.Content.Tasks[0].Targets = []int{1} },
		"short":              func(x *unit) { x.Content.Tasks = x.Content.Tasks[:11] },
	} {
		x := nextUnit(fresh(), "lesson")
		x.Content = fixtureLesson(nil)
		breakIt(&x)
		if err := x.validate(c); err == nil {
			t.Errorf("invalid %s accepted", kind)
		}
	}
}

func TestRetakeUsesOnlySelectedAttempt(t *testing.T) {
	c, p := personalCatalog(t), fresh()
	const id = "01.01.01"
	r := verdict{Feedback: "Нужно уточнение", Next: "Объясните границу", Blockers: []string{"Граница"}, Scores: []int{40, 18, 10, 8, 9},
		Items: []reviewItem{{id + ".01", "ok", "Да"}, {id + ".02", "revise", "Нет"}}}
	p.Practices[id] = []assessment{
		{At: 200, Review: r, Answers: map[string]string{id + ".01": "outsideAttempt"}},
		{At: 100, Review: r, Answers: map[string]string{id + ".02": "privateAnswer"}},
	}
	q := lessonRequest{Kind: "retake", From: id, AttemptAt: 100}
	for _, share := range []bool{false, true} {
		q.Share = share
		u, a, err := q.prepare(p, c)
		if err != nil || !slices.Equal(u.Focus, []int{2}) || u.Score != 85 || bytes.Contains(a.payload, []byte("outsideAttempt")) ||
			bytes.Contains(a.payload, []byte("privateAnswer")) != share {
			t.Fatal("incorrect assessment selection", err)
		}
		u.Content = fixtureLesson(nil)
		if u.validate(c) == nil {
			t.Fatal("retake skipped a failed exercise")
		}
		u.Content = fixtureLesson(u.Focus)
		if err := u.validate(c); err != nil {
			t.Fatal(err)
		}
	}
	p.Practices[id][1].Review.Blockers = []string{}
	if _, _, err := q.prepare(p, c); err == nil {
		t.Fatal("passed attempt accepted")
	}
	p.Practices[id][1].Review.Items[1].Status = "unclear"
	if _, _, err := q.prepare(p, c); err != nil {
		t.Fatal(err)
	}
	q.AttemptAt = 99
	if _, _, err := q.prepare(p, c); err == nil {
		t.Fatal("non-existent attempt accepted")
	}
}

func TestLessonPreviewAndPersistence(t *testing.T) {
	dir, c := t.TempDir(), personalCatalog(t)
	db, err := openStore(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	s := server{store: db}
	raw, _ := json.Marshal(fixtureLesson(nil))
	req := httptest.NewRequest("POST", "/api/lesson/preview", bytes.NewReader(raw))
	w := httptest.NewRecorder()
	s.personalLesson(w, req)
	var u unit
	if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &u) != nil || u.Kind != "import" || len(db.read().Profile.Units) != 0 {
		t.Fatal("unexpected preview", w.Code)
	}
	p := fresh()
	p.Units = []unit{u}
	p.Current = "P01.01.02"
	p.Read["personal/P01/01.md"] = true
	if _, err := db.save(patch{Replace: &p}); err != nil {
		t.Fatal(err)
	}
	db.lock.Close()
	db, err = openStore(dir, c)
	if err != nil {
		t.Fatal(err)
	}
	defer db.lock.Close()
	snap, active := db.material()
	if snap.Revision != 1 || snap.Profile.Current != p.Current || len(active.practices["P01.01"].Tasks) != 12 || c.tasks[p.Current] != "" {
		t.Fatal("personal course was lost or changed the bundled catalog")
	}
	if _, _, _, err := (submission{ID: p.Current, Answers: map[string]string{p.Current: "SELECT 1"}}).prepare(active); err != nil {
		t.Fatal(err)
	}
	if _, err := c.extend([]unit{u, u}); err == nil {
		t.Fatal("duplicate unit accepted")
	}
	child := unit{ID: "P02", Kind: "retake", From: "P01.01", Created: 100, AttemptAt: 99, Focus: []int{2}, Content: fixtureLesson([]int{2})}
	if _, err := c.extend([]unit{u, child}); err != nil {
		t.Fatal(err)
	}
	if _, err := c.extend([]unit{child}); err == nil {
		t.Fatal("orphaned retake accepted")
	}
}

func TestRetakeHistoryMustMatchOriginal(t *testing.T) {
	const id = "01.01.01"
	c, p := personalCatalog(t), fresh()
	r := verdict{Feedback: "Нужно уточнение", Next: "Объясните границу", Blockers: []string{"Граница"}, Scores: []int{40, 18, 10, 8, 9},
		Items: []reviewItem{{id + ".01", "ok", "Да"}, {id + ".02", "revise", "Нет"}}}
	for i := int64(6); i > 0; i-- {
		p.Practices[id] = append(p.Practices[id], assessment{At: i, Review: r,
			Answers: map[string]string{id + ".01": "SELECT 1", id + ".02": "SELECT 2"}})
	}
	u := unit{ID: "P01", Kind: "retake", From: id, Score: 85, Created: 7, AttemptAt: 1, Focus: []int{2}, Content: fixtureLesson([]int{2})}
	p.Units = []unit{u}
	active, err := c.extend(p.Units)
	if err != nil || !p.valid(active) {
		t.Fatal("linked attempt should survive after five newer attempts", err)
	}
	for _, modify := range []func(*unit){
		func(v *unit) { v.AttemptAt = 2 },
		func(v *unit) { v.AttemptAt = 100 },
		func(v *unit) { v.Score = 84 },
		func(v *unit) { v.Focus = []int{1} },
	} {
		v := u
		modify(&v)
		p.Units = []unit{v}
		if p.valid(active) {
			t.Fatal("retake disagrees with source grade or leaves unlinked archive")
		}
	}
	p.Units = []unit{u}
	p.Practices[id][5].Review.Blockers = []string{}
	if p.valid(active) {
		t.Fatal("a passed attempt cannot be a retake source")
	}
	p.Practices[id] = p.Practices[id][:5]
	if p.valid(active) {
		t.Fatal("dangling retake after reset")
	}
}
