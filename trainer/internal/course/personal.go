package course

import (
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"sqllearn/trainer/internal/llm"
)

type Section struct {
	Title    string `json:"title"`
	Body     string `json:"body"`
	SQL      string `json:"sql"`
	Expected string `json:"expected"`
	Pitfall  string `json:"pitfall"`
}

// Trial describes one required part of an answer. Keys are one-based output
// positions in sort priority order, never expressions to evaluate.
type Trial struct {
	Kind     string   `json:"kind"`
	Label    string   `json:"label"`
	Criteria string   `json:"criteria"`
	Inputs   []string `json:"inputs"`
	Keys     []int    `json:"keys"`
}

// SkillNumbers links a task to one or more positions in this lesson's focus.
// Only absence of the field identifies a lesson saved before these links existed.
type SkillNumbers []int

func (s *SkillNumbers) UnmarshalJSON(data []byte) error {
	if string(data) == "null" {
		return errors.New("в поле skills укажи список номеров навыков")
	}
	return json.Unmarshal(data, (*[]int)(s))
}

type Exercise struct {
	Block   string       `json:"block"`
	Text    string       `json:"text"`
	Tables  []string     `json:"tables"`
	Targets []int        `json:"targets"`
	Skills  SkillNumbers `json:"skills,omitempty"`
	Trials  []Trial      `json:"trials,omitempty"`
}

type Content struct {
	Title         string     `json:"title"`
	Objective     string     `json:"objective"`
	Prerequisites string     `json:"prerequisites"`
	Focus         []string   `json:"focus"`
	Sections      []Section  `json:"sections"`
	Questions     []string   `json:"questions"`
	Reading       []string   `json:"reading"`
	Context       string     `json:"context"`
	Rules         []string   `json:"rules"`
	Blockers      []string   `json:"blockers"`
	Tasks         []Exercise `json:"tasks"`
}

// Only the server assigns identifiers and provenance. A standalone lesson file
// has no grades, profile, timestamps, paths, commands or links to other attempts.
type Unit struct {
	ID        string  `json:"id"`
	Kind      string  `json:"kind"`
	Created   int64   `json:"created"`
	Model     string  `json:"model,omitempty"`
	Effort    string  `json:"effort,omitempty"`
	From      string  `json:"from,omitempty"`
	AttemptAt int64   `json:"attemptAt,omitempty"`
	Score     int     `json:"score"`
	Focus     []int   `json:"focus,omitempty"`
	Content   Content `json:"content"`
}

const (
	UnitLimit    = 100
	ContentLimit = 192 << 10
)

var (
	unitID       = regexp.MustCompile(`^P([0-9]{2}|100)$`)
	firstKeyword = regexp.MustCompile(`(?i)^(select|values|with)\b`)
	// This is an editorial filter only. Isolation is provided by the browser
	// worker. Generated examples are never run or evaluated by the Go server.
	unsuitable   = regexp.MustCompile("(?i);|--|/\\*|```|\\\\|\\b(insert|update|delete|merge|copy|call|create|alter|drop|truncate|grant|revoke|do|into|set_config|nextval|setval|pg_sleep\\w*|pg_read\\w*|pg_advisory\\w*|pg_terminate_backend|pg_cancel_backend|dblink\\w*|lo_import|lo_export)\\b")
	unsafeMarkup = regexp.MustCompile("(?i)```|https?://|www\\.|\\]\\s*\\(|<[a-z!/]|\\x00|[\u202a-\u202e\u2066-\u2069]")
)

func prose(text string, low, high int) bool {
	n := utf8.RuneCountInString(strings.TrimSpace(text))
	return n >= low && n <= high && !unsafeMarkup.MatchString(text)
}

func normalized(text string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return unicode.ToLower(r)
		}
		return -1
	}, text)
}

func listOK(items []string, low, high int) bool {
	seen := map[string]bool{}
	for _, t := range items {
		key := normalized(t)
		if !prose(t, 5, 1200) || key == "" || seen[key] {
			return false
		}
		seen[key] = true
	}
	return len(items) >= low && len(items) <= high
}

// Validate checks imported and generated lessons before either can enter
// the catalog. A retake may reference only an earlier practice.
func (u Unit) Validate(c *Catalog) error {
	if !unitID.MatchString(u.ID) || u.ID == "P00" || !ValidTime(u.Created) || u.Created == 0 || !llm.ValidChoice(u.Model, u.Effort) {
		return errors.New("некорректные метаданные урока")
	}
	parent, related := c.practices[u.From]
	if u.Kind == "retake" {
		if !related || u.Score < 0 || u.Score > 100 || len(u.Focus) == 0 || u.AttemptAt <= 0 || !ValidTime(u.AttemptAt) {
			return errors.New("неизвестная исходная попытка")
		}
	} else if (u.Kind != "lesson" && u.Kind != "import") || u.From != "" || len(u.Focus) > 0 || u.AttemptAt != 0 || u.Score != 0 {
		return errors.New("неверный вид урока")
	}
	if err := u.Content.validateText(c.sources); err != nil {
		return err
	}
	return u.validateTasks(parent, c.tables)
}

func (l Content) validateText(sources []string) error {
	raw, err := json.Marshal(l)
	if err != nil || len(raw) > ContentLimit || !prose(l.Title, 3, 100) || strings.ContainsAny(l.Title, "\n\r") ||
		!prose(l.Objective, 15, 1500) || !prose(l.Prerequisites, 10, 1500) || !prose(l.Context, 20, 5000) {
		return errors.New("проверь название, цель, требования к подготовке и условия практики. Размер урока не должен превышать 192 КиБ")
	}
	if !listOK(l.Focus, 2, 8) || !listOK(l.Questions, 3, 8) || !listOK(l.Rules, 2, 8) || !listOK(l.Blockers, 2, 8) {
		return errors.New("проверь списки навыков, вопросов для самопроверки, правил и блокирующих ошибок. Соблюдай ограничения на длину и число пунктов, исключи повторы")
	}
	if len(l.Reading) < 2 || len(l.Reading) > 6 {
		return errors.New("укажи от двух до шести источников по PostgreSQL 18")
	}
	for i, key := range l.Reading {
		if !slices.Contains(sources, key) || slices.Contains(l.Reading[:i], key) {
			return errors.New("источник повторяется или отсутствует в каталоге PostgreSQL 18")
		}
	}
	if len(l.Sections) < 2 || len(l.Sections) > 5 {
		return errors.New("нужно от двух до пяти учебных разделов")
	}
	titles, examples := map[string]bool{}, map[string]bool{}
	for i, sec := range l.Sections {
		sql := strings.TrimSuffix(strings.TrimSpace(sec.SQL), ";")
		if !prose(sec.Title, 3, 150) || strings.ContainsAny(sec.Title, "\n\r") || titles[normalized(sec.Title)] ||
			!prose(sec.Body, 300, 8000) || !prose(sec.Pitfall, 20, 2000) || !prose(sec.Expected, 10, 2000) {
			return fmt.Errorf("раздел %d: нужны уникальный заголовок, объяснение длиной от 300 до 8000 знаков, ожидаемый результат и контрпример", i+1)
		}
		if len(sql) > 4096 || !firstKeyword.MatchString(sql) || unsuitable.MatchString(sql) || examples[normalized(sql)] {
			return fmt.Errorf("раздел %d: нужен отдельный пример SELECT, WITH или VALUES без команд изменения данных и комментариев", i+1)
		}
		titles[normalized(sec.Title)], examples[normalized(sql)] = true, true
	}
	return nil
}

func (t Exercise) validateTrials() error {
	if len(t.Trials) < 1 || len(t.Trials) > 32 {
		return errors.New("опиши от 1 до 32 частей ответа")
	}
	labels := map[string]bool{}
	for i, part := range t.Trials {
		label := normalized(part.Label)
		if !prose(part.Label, 1, 100) || strings.ContainsAny(part.Label, "\n\r") || label == "" || labels[label] ||
			!prose(part.Criteria, 15, 1200) {
			return fmt.Errorf("для части %d укажи критерий проверки и название, которое не повторяется в других частях", i+1)
		}
		labels[label] = true
		if part.Inputs == nil || part.Keys == nil {
			return fmt.Errorf("в части %d укажи оба списка, inputs и keys", i+1)
		}
		switch part.Kind {
		case "rows":
			// PostgreSQL allows at most 1664 columns in a result set.
			seen := map[int]bool{}
			for _, k := range part.Keys {
				if k < 1 || k > 1664 || seen[k] {
					return fmt.Errorf("в части %d перечисли номера столбцов сортировки от 1 до 1664 без повторов", i+1)
				}
				seen[k] = true
			}
			if len(t.Tables) > 0 && len(part.Inputs) == 0 {
				continue
			}
		case "reason", "lab":
			if len(part.Keys) != 0 {
				return fmt.Errorf("для части %d оставь список keys пустым, поскольку в ней нет выборки", i+1)
			}
		default:
			return fmt.Errorf("в поле kind части %d укажи rows, reason или lab", i+1)
		}
		// Inputs may differ by just a number's sign or the case of a letter.
		if len(part.Inputs) != 2 || !prose(part.Inputs[0], 5, 1200) || !prose(part.Inputs[1], 5, 1200) ||
			strings.TrimSpace(part.Inputs[0]) == strings.TrimSpace(part.Inputs[1]) {
			return fmt.Errorf("в поле inputs части %d укажи два разных описания длиной от 5 до 1200 знаков каждое", i+1)
		}
	}
	return nil
}

func (l Content) validateSkills() error {
	uses := make([]int, len(l.Focus))
	for i, t := range l.Tasks {
		if len(t.Skills) == 0 || len(t.Skills) > len(uses) {
			return fmt.Errorf("в поле skills задания %d укажи хотя бы один номер навыка из списка focus и исключи повторы", i+1)
		}
		for j, n := range t.Skills {
			if n < 1 || n > len(uses) || slices.Contains(t.Skills[:j], n) {
				return fmt.Errorf("в поле skills задания %d перечисли номера навыков от 1 до %d без повторов", i+1, len(uses))
			}
			uses[n-1]++
		}
	}
	for i, count := range uses {
		if count < 2 {
			return fmt.Errorf("для навыка %d из списка focus подготовь хотя бы два разных задания", i+1)
		}
	}
	return nil
}

func (u Unit) validateTasks(parent Practice, tables map[string]bool) error {
	tasks := u.Content.Tasks
	if len(tasks) < 12 || len(tasks) > 20 {
		return errors.New("в практике должно быть от 12 до 20 заданий")
	}
	known, needed := map[string]bool{}, map[int]bool{}
	for _, t := range parent.Tasks {
		known[normalized(t.Text)] = true
	}
	for _, n := range u.Focus {
		if n < 1 || n > len(parent.Tasks) || needed[n] {
			return errors.New("проверь номера заданий для повторения")
		}
		needed[n] = true
	}
	counts := map[string]int{}
	last := ""
	// Version 1.6 introduced trials. Earlier lessons omit both fields.
	hasSkills := slices.ContainsFunc(tasks, func(t Exercise) bool { return t.Skills != nil })
	if hasSkills {
		if err := u.Content.validateSkills(); err != nil {
			return err
		}
	}
	hasTrials := hasSkills || slices.ContainsFunc(tasks, func(t Exercise) bool { return t.Trials != nil })
	for i, t := range tasks {
		text := normalized(t.Text)
		if len(t.Block) != 1 || !strings.Contains("ABCDE", t.Block) || t.Block < last ||
			!prose(t.Text, 60, 4000) || known[text] || t.Tables == nil || t.Targets == nil {
			return fmt.Errorf("задание %d: проверь порядок блоков, длину и уникальность условия, а также списки tables и targets", i+1)
		}
		for k, table := range t.Tables {
			if !tables[table] || slices.Contains(t.Tables[:k], table) {
				return fmt.Errorf("задание %d: имя таблицы повторяется или такой таблицы нет в схеме academy", i+1)
			}
		}
		if hasTrials {
			if err := t.validateTrials(); err != nil {
				return fmt.Errorf("задание %d: %w", i+1, err)
			}
		}
		for k, n := range t.Targets {
			if !slices.Contains(u.Focus, n) || slices.Contains(t.Targets[:k], n) {
				return fmt.Errorf("задание %d: в списке targets номер повторяется или отсутствует среди заданий для повторения", i+1)
			}
			delete(needed, n)
		}
		known[text], last = true, t.Block
		counts[t.Block]++
	}
	if counts["A"] < 2 || counts["B"] < 2 || counts["C"] < 2 || counts["D"] < 1 || counts["E"] < 1 {
		return errors.New("в блоках A, B и C должно быть не меньше двух заданий, а в D и E — не меньше одного")
	}
	if len(needed) > 0 {
		return errors.New("в пересдаче пропущены задания для повторения")
	}
	return nil
}

// Extend builds the entire personal catalog off to the side. Units are
// ordered: validating each against its predecessors also disallows cycles.
func (c *Catalog) Extend(units []Unit) (*Catalog, error) {
	if len(units) == 0 {
		return c, nil
	}
	if len(units) > UnitLimit {
		return nil, errors.New("в профиле уже 100 личных уроков")
	}
	next := *c
	next.docs, next.tasks, next.practices = maps.Clone(c.docs), maps.Clone(c.tasks), maps.Clone(c.practices)
	for _, u := range units {
		if err := u.Validate(&next); err != nil {
			return nil, err
		}
		l := u.Content
		p := Practice{
			ID:     u.ID + ".01",
			Lesson: l.Title,
			Intro: l.Context + "\nПравила:\n" + strings.Join(l.Rules, "\n") +
				"\nБлокирующие ошибки:\n" + strings.Join(l.Blockers, "\n"),
		}
		if _, exists := next.practices[p.ID]; exists {
			return nil, errors.New("идентификатор урока уже занят")
		}
		for i := 0; i < len(l.Sections)+2; i++ {
			next.docs[fmt.Sprintf("personal/%s/%02d.md", u.ID, i)] = true
		}
		for _, sec := range l.Sections {
			p.Notes = append(p.Notes, sec.Title+"\n"+sec.Body+"\n"+sec.Pitfall)
		}
		for i, t := range l.Tasks {
			item := Task{
				ID: fmt.Sprintf("%s.%02d", p.ID, i+1), Number: i + 1,
				Block: t.Block, Text: t.Text, Tables: slices.Clone(t.Tables), Targets: slices.Clone(t.Targets),
			}
			p.Tasks = append(p.Tasks, item)
			next.tasks[item.ID] = p.ID
		}
		next.practices[p.ID] = p
	}
	return &next, nil
}

// NextUnit allocates the first free ID. An empty ID means the profile is full.
func NextUnit(units []Unit, kind string) Unit {
	used := map[string]bool{}
	for _, u := range units {
		used[u.ID] = true
	}
	for i := 1; i <= UnitLimit; i++ {
		id := fmt.Sprintf("P%02d", i)
		if !used[id] {
			return Unit{ID: id, Kind: kind, Created: time.Now().UnixMilli()}
		}
	}
	return Unit{}
}

// ValidTime limits stored Unix milliseconds to the supported browser range.
func ValidTime(ms int64) bool { return ms >= 0 && ms < 8640000000000000 }
