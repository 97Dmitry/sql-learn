// Package course owns the teaching material, assessment rules and personal lesson format.
package course

import (
	"encoding/json"
	"errors"
	"io/fs"
	"regexp"
	"slices"
	"strings"
)

type Task struct {
	ID      string   `json:"id"`
	Number  int      `json:"number"`
	Block   string   `json:"block"`
	Text    string   `json:"text"`
	Tables  []string `json:"tables,omitempty"`
	Targets []int    `json:"targets,omitempty"`
}

type Practice struct {
	ID          string            `json:"id"`
	Intro       string            `json:"intro"`
	BlockIntros map[string]string `json:"blockIntros,omitempty"`
	Tasks       []Task            `json:"tasks"`
	Lesson      string            `json:"lesson"`
	Notes       []string          `json:"notes"`
}

// Catalog is indexed once at startup. A catalog and the practices returned
// from it are read-only; Extend builds a new index for a different profile.
type Catalog struct {
	tasks     map[string]string
	practices map[string]Practice
	docs      map[string]bool
	schema    json.RawMessage
	rubric    string
	tables    map[string]bool
	sources   []string
}

func (c *Catalog) Practice(id string) (Practice, bool) {
	p, ok := c.practices[id]
	return p, ok
}

// ForTask returns the containing practice. The warmup is a valid task with
// no containing practice, so it can be saved but never sent for grading.
func (c *Catalog) ForTask(id string) (Practice, bool) {
	return c.Practice(c.tasks[id])
}

func (c *Catalog) HasTask(id string) bool {
	_, ok := c.tasks[id]
	return ok
}

func (c *Catalog) HasDocument(path string) bool { return c.docs[path] }
func (c *Catalog) Rubric() string               { return c.rubric }
func (c *Catalog) Schema() json.RawMessage      { return slices.Clone(c.schema) }
func (c *Catalog) Sources() []string            { return slices.Clone(c.sources) }

// Laboratory tasks can refer to a setup, plan or input specified only in
// the lecture. Resolve it here, from the public course, before any review.
const eventsContract = "course/module-08/lesson-07-data-generator/lecture/03-contract.md"

func (p *Practice) includeNotes(module string, chapters []string, docs map[string]string) error {
	var text strings.Builder
	text.WriteString(p.Intro)
	for _, instruction := range p.BlockIntros {
		text.WriteByte('\n')
		text.WriteString(instruction)
	}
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
				return errors.New("не удалось найти материал для проверки: " + key)
			}
			p.Notes = append(p.Notes, docs[key])
			hasEvents = hasEvents || key == eventsContract
		}
	}
	if !hasEvents && (strings.Contains(conditions, "08.07") || strings.Contains(conditions, "sandbox.events") ||
		strings.Contains(conditions, "`events`")) {
		if docs[eventsContract] == "" {
			return errors.New("нет описания требований к стенду урока 08.07")
		}
		p.Notes = append(p.Notes, docs[eventsContract])
	}
	return nil
}

// Load reads only the public bundle. Never walk the user's checkout at runtime.
func Load(files fs.FS) (*Catalog, error) {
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
				Practices []Practice
			}
		}
		Docs   map[string]string
		Tables json.RawMessage
	}
	if err = json.Unmarshal(data, &course); err != nil {
		return nil, err
	}
	c := &Catalog{
		tasks: map[string]string{"warmup": ""}, practices: make(map[string]Practice),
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
					return nil, errors.New("в курсе пропущена или повторяется практика")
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
		return nil, errors.New("в сборке нет части учебных материалов")
	}
	return c, nil
}

func (p Practice) IDs() []string {
	ids := make([]string, len(p.Tasks))
	for i, t := range p.Tasks {
		ids[i] = t.ID
	}
	return ids
}
