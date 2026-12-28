import {Course, pad, type Lesson, type Task} from './course'
import {passed, type Profile} from './profile'

export type Origin = {from: string; attemptAt: number}
export type Section = {title: string; body: string; sql: string; expected: string; pitfall: string}
const groups = {A: 'Основы', B: 'Перенос знаний', C: 'Граничные случаи', D: 'Работа с документацией', E: 'Итоговая задача'}
type ExerciseSpec = {text: string; block: keyof typeof groups; tables: string[]; targets: number[]}
export type Content = {
  title: string; objective: string; prerequisites: string; focus: string[]; sections: Section[]
  questions: string[]; reading: string[]; context: string; rules: string[]; blockers: string[]; tasks: ExerciseSpec[]
}
export type Unit = Partial<Origin> & {
  id: string; created: number; kind: 'lesson'|'retake'|'import'; model?: string; effort?: string
  focus?: number[]; score: number; content: Content
}
export type LessonRequest = Partial<Origin> & {
  kind: 'retake'|'lesson'; topic: string; share: boolean; model: string; effort: string
}

// The only active Markdown here is our own. Literal prose stays literal, apart
// from paired backticks for SQL names. No HTML, external images or custom URLs.
const literal = (s: string) => s.replace(/([\\`*_[\]<>!#|()~+.\-=])/g, '\\$1')
function text(raw: string) {
  return raw.trim().replace(/\s*\n\s*/g, '\n\n').split(/(`[^`\n]+`)/g)
    .map((s, i) => i % 2 ? s : literal(s)).join('')
}
const bullets = (lines: string[]) => lines.map(s => '- ' + text(s)).join('\n')
export const unitPath = (id: string) => `personal/${id}/`
export const firstTask = (id: string) => `${id}.01.01`
export const reference = (key: string) => `https://www.postgresql.org/docs/18/${key}.html`

export function material(u: Unit) {
  const l = u.content
  const path = unitPath(u.id)
  const contents = [
    `# ${text(l.title)}\n\n${text(l.objective)}\n\n## Что нужно знать\n\n${text(l.prerequisites)}\n\n## Цели\n\n${bullets(l.focus)}\n\n` +
      (u.kind === 'retake' ? `Пересдача практики ${u.from}. Задания для повторения: ${u.focus!.join(', ')}.\n\n` : '') +
      '> Личный урок. Сверяй прогнозы с PostgreSQL и первоисточниками. Перед запуском внимательно проверь текст примера.',
    ...l.sections.map(s => `# ${text(s.title)}\n\n${text(s.body)}\n\n## Пример\n\n\`\`\`sql\n${s.sql.trim()}\n\`\`\`\n\n` +
      `## Ожидаемый результат\n\n${text(s.expected)}\n\n## Граничный случай\n\n${text(s.pitfall)}`),
    `# Самопроверка и чтение\n\n${bullets(l.questions)}\n\n## Источники PostgreSQL 18\n\n` +
      l.reading.map(key => `- [${key}](${reference(key)})`).join('\n'),
  ]
  const docs = Object.fromEntries(contents.map((body,i) => [`${path}${pad(i)}.md`, body]))
  const intro = `## Контекст\n\n${text(l.context)}\n\n## Правила сдачи\n\n${bullets(l.rules)}\n\n` +
    `## Блокирующие ошибки\n\n${bullets(l.blockers)}\n\nПорог — 70 из 100 без блокирующих ошибок и непроверенных ответов. [Критерии оценки](../../course/review-rubric.md).`
  const id = u.id + '.01'
  const tasks = l.tasks.map((t, i): Task => ({
    id: `${id}.${pad(i+1)}`, number: i+1, text: text(t.text), block: `Блок ${t.block}. ${groups[t.block]}`,
    tables: t.tables, targets: t.targets,
  }))
  const lesson: Lesson = {id: u.id, title: l.title, path: path+'index.md', chapters: Object.keys(docs),
    practices: [{id, intro, tasks, path: path+'practice.md'}]}
  return {docs, lesson}
}

export function withPersonal(base: Course, units?: Unit[]) {
  if (!units?.length) return base
  const docs = {...base.data.docs}
  const lessons = units.map(u => {
    const entry = material(u)
    Object.assign(docs, entry.docs)
    return entry.lesson
  })
  const personal = {id: 'P', path: 'personal/index.md', title: 'Мои уроки', lessons}
  return new Course({...base.data, docs, modules: [...base.data.modules, personal]})
}

// A remediated practice gets one credit, even after several failed retakes.
// Never mutate the original grade or mark old answers correct.
export function credits(profile: Profile) {
  const wins = new Map<string, string>()
  for (const [id, attempts] of Object.entries(profile.practices)) {
    const current = attempts.find(a => Object.entries(a.answers).every(([k,s]) => profile.tasks[k]?.code === s))
    if (current && passed(current.review)) wins.set(id, id)
  }
  for (const u of [...profile.units ?? []].reverse()) {
    if (!u.from || !profile.practices[u.from]?.some(a => a.at === u.attemptAt)) continue
    const source = wins.get(u.id + '.01')
    if (source && !wins.has(u.from)) wins.set(u.from,source)
  }
  return wins
}

export function removeUnit(profile: Profile, id: string): Profile {
  const tasks = {...profile.tasks}, practices = {...profile.practices}, read = {...profile.read}
  for (const t of Object.keys(tasks)) if (t.startsWith(id+'.')) delete tasks[t]
  for (const key of Object.keys(read)) if (key.startsWith(unitPath(id))) delete read[key]
  delete practices[id+'.01']
  const units = profile.units?.filter(u => u.id !== id)
  for (const [key, attempts] of Object.entries(practices)) {
    practices[key] = attempts.filter((a,i) => i < 5 || units?.some(u => u.from === key && u.attemptAt === a.at))
  }
  return {...profile, practices, tasks, read, units,
    current: profile.current.startsWith(id+'.') ? 'warmup' : profile.current}
}

// A reset removes the original score and its links. Keep the actual lesson
// available as independent material (including any subsequent, still valid work).
export function detachCleared(profile: Profile): Profile {
  if (!profile.units?.length) return profile
  const units = profile.units.map((u): Unit => {
    if (!u.from || profile.practices[u.from]?.some(a => a.at === u.attemptAt)) return u
    return {id: u.id, created: u.created, kind: 'lesson', model: u.model, effort: u.effort, score: 0,
      content: {...u.content, tasks: u.content.tasks.map(t => ({...t, targets: []}))}}
  })
  return {...profile, units}
}
