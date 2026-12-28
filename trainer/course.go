package main

import (
	"encoding/json"
	"errors"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

// Only the public course bundle is embedded. Never walk the user's checkout at runtime.
type task struct {
	ID      string   `json:"id"`
	Number  int      `json:"number"`
	Block   string   `json:"block"`
	Text    string   `json:"text"`
	Tables  []string `json:"tables,omitempty"`
	Targets []int    `json:"targets,omitempty"`
}

type practice struct {
	ID     string   `json:"id"`
	Intro  string   `json:"intro"`
	Tasks  []task   `json:"tasks"`
	Lesson string   `json:"lesson"`
	Notes  []string `json:"notes"`
}

type catalog struct {
	tasks     map[string]string
	practices map[string]practice
	docs      map[string]bool
	schema    json.RawMessage
	rubric    string
	tables    map[string]bool
	sources   []string
}

// Laboratory tasks can refer to a setup, plan or input specified only in
// the lecture. Resolve it here, from the public course, before any review.
const eventsContract = "course/module-08/lesson-07-data-generator/lecture/03-contract.md"

func (p *practice) includeNotes(module string, chapters []string, docs map[string]string) error {
	var text strings.Builder
	text.WriteString(p.Intro)
	for _, t := range p.Tasks {
		text.WriteByte('\n')
		text.WriteString(t.Text)
	}
	conditions := text.String()
	hasEvents := false
	for _, key := range chapters {
		_, name, _ := strings.Cut(key, "/lecture/")
		body := len(name) > 2 && name[:2] > "00" && name[:2] < "90"
		if strings.HasSuffix(key, "/summary.md") || (name != "" &&
			(module >= "08" && body || strings.Contains(conditions, name) ||
				strings.HasSuffix(name, "-contract.md") || strings.HasSuffix(name, "-policy.md"))) {
			if docs[key] == "" {
				return errors.New("нет материала проверки: " + key)
			}
			p.Notes = append(p.Notes, docs[key])
			hasEvents = hasEvents || key == eventsContract
		}
	}
	if !hasEvents && (strings.Contains(conditions, "08.07") || strings.Contains(conditions, "sandbox.events") ||
		strings.Contains(conditions, "`events`")) {
		if docs[eventsContract] == "" {
			return errors.New("отсутствует контракт стенда 08.07")
		}
		p.Notes = append(p.Notes, docs[eventsContract])
	}
	return nil
}

func loadCatalog(files fs.FS) (*catalog, error) {
	data, err := fs.ReadFile(files, "bundle/course.json")
	if err != nil {
		return nil, err
	}
	var course struct {
		Modules []struct {
			ID      string
			Lessons []struct {
				Title     string
				Chapters  []string
				Practices []practice
			}
		}
		Docs   map[string]string
		Tables json.RawMessage
	}
	if err = json.Unmarshal(data, &course); err != nil {
		return nil, err
	}
	c := &catalog{
		tasks: map[string]string{"warmup": ""}, practices: make(map[string]practice),
		docs: make(map[string]bool), schema: course.Tables, rubric: course.Docs["course/review-rubric.md"],
	}
	var tables []struct{ Name string }
	if err := json.Unmarshal(course.Tables, &tables); err != nil {
		return nil, err
	}
	c.tables = make(map[string]bool)
	for _, table := range tables {
		c.tables[table.Name] = true
	}
	source := regexp.MustCompile(`https://www\.postgresql\.org/docs/18/([a-z0-9-]+)\.html`)
	for key, text := range course.Docs {
		c.docs[key] = true
		for _, match := range source.FindAllStringSubmatch(text, -1) {
			c.sources = append(c.sources, match[1])
		}
	}
	slices.Sort(c.sources)
	c.sources = slices.Compact(c.sources)
	for _, m := range course.Modules {
		for _, l := range m.Lessons {
			for _, p := range l.Practices {
				p.Lesson = l.Title
				if err := p.includeNotes(m.ID, l.Chapters, course.Docs); err != nil {
					return nil, err
				}
				if _, exists := c.practices[p.ID]; exists || len(p.Tasks) == 0 || p.ID == "" {
					return nil, errors.New("повтор или отсутствие практики в курсе")
				}
				c.practices[p.ID] = p
				for _, t := range p.Tasks {
					if _, exists := c.tasks[t.ID]; exists || t.ID == "" {
						return nil, errors.New("некорректный номер задания")
					}
					c.tasks[t.ID] = p.ID
				}
			}
		}
	}
	if len(c.practices) == 0 || len(c.docs) == 0 || len(c.schema) == 0 {
		return nil, errors.New("учебный набор неполон")
	}
	return c, nil
}
