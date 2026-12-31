import {pad} from '../../../shared/lib'
import type {Origin} from '../../../shared/navigation'
import {Course, type Lesson, type Task} from './catalog'

export type Section = {title: string; body: string; sql: string; expected: string; pitfall: string}
const groups = {A: 'Основы', B: 'Применение в новых условиях', C: 'Пограничные случаи', D: 'Работа с документацией', E: 'Итоговые задания'}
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
    `# ${text(l.title)}\n\n${text(l.objective)}\n\n## Что нужно знать\n\n${text(l.prerequisites)}\n\n## Чему ты научишься\n\n${bullets(l.focus)}\n\n` +
      (u.kind === 'retake' ? `Пересдача практики ${u.from}. Задания для повторения: ${u.focus!.join(', ')}.\n\n` : '') +
      '> Личный урок. Проверь текст запроса перед запуском. Сравни полученный результат с ожидаемым и сверь объяснение с документацией PostgreSQL.',
    ...l.sections.map(s => `# ${text(s.title)}\n\n${text(s.body)}\n\n\`\`\`sql\n${s.sql.trim()}\n\`\`\`\n\n` +
      `${text(s.expected)}\n\n${text(s.pitfall)}`),
    `# Вопросы для самопроверки\n\n${bullets(l.questions)}\n\n## Документация PostgreSQL 18\n\n` +
      l.reading.map(key => `- [${key}](${reference(key)})`).join('\n'),
  ]
  const docs = Object.fromEntries(contents.map((body,i) => [`${path}${pad(i)}.md`, body]))
  const intro = `## Контекст\n\n${text(l.context)}\n\n## Правила сдачи\n\n${bullets(l.rules)}\n\n` +
    `## Блокирующие ошибки\n\n${bullets(l.blockers)}\n\nДля зачёта нужно набрать не менее 70 баллов из 100. Все ответы должны быть проверены. Если в решении есть блокирующая ошибка, практика не засчитывается. [Критерии оценки](../../course/review-rubric.md).`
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
