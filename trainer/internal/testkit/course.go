// Package testkit provides synthetic course material shared only by tests.
package testkit

import (
	"fmt"
	"strings"
	"testing"
	"testing/fstest"

	"sqllearn/trainer/internal/course"
)

func Catalog(t *testing.T) *course.Catalog {
	t.Helper()
	raw := `{"docs":{"lesson.md":"https://www.postgresql.org/docs/18/sql-select.html https://www.postgresql.org/docs/18/queries-order.html",
		"course/module-08/lesson-07-data-generator/lecture/03-contract.md":"Контрольный объём"},
		"tables":[{"name":"products"}],"modules":[{"lessons":[
		{"title":"Тест","practices":[{"id":"01.01.01","intro":"Условия",
		"blockIntros":{"Блок A":"Проверь границу","Блок B":"Укажи объём по 08.07"},"tasks":[
		{"id":"01.01.01.01","number":1,"block":"Блок A","text":"Проверка вывода"},
		{"id":"01.01.01.02","number":2,"block":"Блок B","text":"Вторая задача"}]}]}]}]}`
	c, err := course.Load(fstest.MapFS{"bundle/course.json": {Data: []byte(raw)}})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

// This data exists only in the test binary. A retake deliberately has
// different tasks so that the duplicate check is exercised as well.
func Lesson(targets []int) course.Content {
	title := "Тренировка: границы цены"
	if len(targets) != 0 {
		title = "Повторение: порядок и равные цены"
	}
	l := course.Content{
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
		l.Sections = append(l.Sections, course.Section{
			Title: section, Body: strings.Repeat("В проверочном примере граница совпадает с одним из значений. ", 6),
			SQL: fmt.Sprintf("SELECT %d AS boundary;", i+1), Expected: "Одна строка с границей диапазона.",
			Pitfall: "Условие без равенства меняет набор данных на границе.",
		})
	}
	for i, b := range "AAABBBCCCDDE" {
		t := course.Exercise{Block: string(b), Text: fmt.Sprintf("%s. Покажи product_id и price для цен от %d включительно по возрастанию цены и номера товара.", title, i+1), Tables: []string{"products"}, Targets: []int{}}
		t.Skills = []course.SkillNumbers{{1}, {1, 2}, {2}}[i%3]
		t.Trials = []course.Trial{{
			Kind: "rows", Label: "Товары по цене", Inputs: []string{}, Keys: []int{2, 1},
			Criteria: fmt.Sprintf("Проверь, что цена не ниже %d, а товары с одинаковой ценой идут по возрастанию номера.", i+1),
		}}
		if i == 1 {
			t.Text += "\n\nОбъясни порядок товаров с равными ценами и проверь границу отбора на примерах с ценами 1, 2 и 3."
			t.Trials = append(t.Trials, course.Trial{
				Kind: "reason", Label: "Объяснение порядка", Keys: []int{},
				Criteria: "Объясни, от чего зависит порядок строк при равных ценах.",
				Inputs:   []string{"Как определить первый товар при равных ценах?", "У товаров с номерами 7 и 3 цена равна 10."},
			}, course.Trial{
				Kind: "lab", Label: "Проверка границы", Keys: []int{},
				Criteria: "Сопоставь цены до и после применения фильтра. Отдельно проверь равенство на границе.",
				Inputs:   []string{"Примени фильтр к ценам 1 и 3. Сравни число строк с числом цен выше границы.", "Добавь в пример цену 2. Проверь, изменилась ли выдача."},
			})
		}
		for j, n := range targets {
			if j%12 == i {
				t.Targets = append(t.Targets, n)
			}
		}
		l.Tasks = append(l.Tasks, t)
	}
	return l
}
