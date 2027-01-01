import {pad} from '../../../shared/lib'
import type {Origin} from '../../../shared/navigation'
import {inputs, type TrialPart} from './trials'
import {Course, type Lesson, type Skill, type Task} from './catalog'

export type Section = {title: string; body: string; sql: string; expected: string; pitfall: string}
const groups = {A: 'Основы', B: 'Применение в новых условиях', C: 'Пограничные случаи', D: 'Работа с документацией', E: 'Итоговые задания'}
type Criterion = {kind: TrialPart['kind']; label:string; criteria:string; inputs:string[]; keys:number[]}
type ExerciseSpec = {text: string; block: keyof typeof groups; tables: string[]; targets: number[]; skills?: number[]; trials?: Criterion[]}

function personalPart({kind,label,criteria,inputs: cases,keys}: Criterion): TrialPart {
  if (kind === 'rows') {
    const adapt = cases.length > 0
    return {kind,label,criteria,adapt,controlKeys:keys.map(k => k-1),inputs:adapt ? [
      {title:'Исходные данные',instruction:'Используй значения из условия.'},
      ...cases.map((instruction,i) => ({title:i ? 'Третий пример':'Второй пример',instruction})),
    ] : inputs}
  }
  const titles = kind === 'lab' ? ['Обычный случай','Граничный случай'] : ['Самопроверка','Контрпример']
  return {kind,label,criteria,inputs:cases.map((instruction,i) => ({title:titles[i],instruction}))}
}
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
    corrects: u.from ? t.targets.map(n => u.from + '.' + pad(n)) : undefined,
    trials: {
      version: String(u.created), skill: l.title,
      // Legacy lesson files predate per-task criteria. Retain all of their
      // questions and counterexamples without guessing a key from the SQL.
      parts: t.trials?.map(personalPart) ?? [
        {kind:'rows', label:'Сравнение с контрольным запросом', inputs,
          criteria:'В этом уроке для выборок нет отдельных критериев. На каждом из трёх наборов данных сравни результат с результатом контрольного запроса. Если в условии задан порядок строк, проверь его самостоятельно.'},
        ...Array.from({length:Math.max(l.focus.length+l.rules.length,l.sections.length,l.questions.length)},
          (_,i) => [...l.focus,...l.rules][i] ?? l.objective)
          .map((criterion, n) => ({
            kind:'reason' as const, label:'Самопроверка ' + (n+1), criteria:criterion,
            inputs:[
              {title:'Обоснование', instruction:l.questions[n % l.questions.length] || 'Почему твой способ даёт нужный результат?'},
              {title:'Контрпример', instruction:l.sections[n % l.sections.length]?.pitfall || l.blockers[n % l.blockers.length] || 'Приведи данные, на которых ошибка меняет результат.'},
            ],
          })),
        {kind:'lab',optional:true,label:'Опыт на стенде',criteria:'Если в задании требуется опыт, запиши прогноз в протокол. После завершения опыта проверь состояние данных и сравни его с прогнозом.',
          inputs:[{title:'Обычный случай',instruction:'Опиши начальное состояние и воспроизведи действия из условия на учебном стенде.'},
            {title:'Граничный случай',instruction:'Измени одно условие опыта. Как это повлияет на результат и почему?'}]},
      ],
    },
  }))
  const lesson: Lesson = {id: u.id, title: l.title, path: path+'index.md', chapters: Object.keys(docs),
    practices: [{id, intro, tasks, path: path+'practice.md'}]}
  return {docs, lesson}
}

// Old files have goals and sections but no per-task indices. Prefer shared
// terms, then spread equally relevant candidates across the practice.
function personalSkills(u: Unit, lesson: Lesson): Skill[] {
  const {focus,sections,prerequisites,objective,tasks} = u.content
  const items = lesson.practices[0].tasks
  const terms = (s:string) => new Set(s.toLowerCase().match(/[\p{L}\d_]{3,}/gu))
  const weights = focus.map(s => {
    const words = terms(s)
    return (text:string) => [...terms(text)].filter(word => words.has(word)).length
  })
  const groups = tasks.map((t,i) => {
    if (t.skills) return t.skills.map(n => n-1)
    const scores = weights.map(weight => weight([t.text,...t.tables].join(' ')))
    const best = Math.max(...scores)
    return best ? scores.flatMap((s,k) => s===best ? [k] : []) : [i % focus.length]
  })
  return focus.map((goal,i) => {
    const weight = weights[i]
    const positions = items.map((t,k) => ({t,k,score:weight(t.text)}))
    const group = positions.filter(({k}) => groups[k].includes(i))
    if (group.length < 2) {
      const other = positions.filter(t => !group.includes(t)).sort((a,b) => b.score-a.score)
      group.push(...other.slice(0,2-group.length))
    }
    group.sort((a,b) => a.k-b.k)
    const ids = group.map(({t}) => t.id)
    const chapters = sections.map((s,k) => ({k,score:weight(s.title + ' ' + s.body)})).sort((a,b) => b.score-a.score)
    const chapter = chapters[0].score ? chapters[0].k : i % sections.length
    return {id:u.id+'.'+pad(i+1), lesson:u.id,title:goal,description:objective,
      chapter:lesson.chapters[chapter+1], prerequisites, requires:[],tasks:ids,practice:ids[0],control:ids.at(-1)!}
  })
}

export function withPersonal(base: Course, units?: Unit[]) {
  if (!units?.length) return base
  const docs = {...base.data.docs}
  const skills = base.skills.map(skill => ({...skill,tasks:skill.tasks.slice()}))
  const lessons = units.map(u => {
    const entry = material(u)
    Object.assign(docs, entry.docs)
    for (const t of entry.lesson.practices[0].tasks) {
      if (!t.corrects?.length) continue
      for (const skill of skills) {
        if (t.corrects.some(id => skill.tasks.includes(id))) skill.tasks.push(t.id)
      }
    }
    skills.push(...personalSkills(u,entry.lesson))
    return entry.lesson
  })
  const personal = {id: 'P', path: 'personal/index.md', title: 'Мои уроки', lessons}
  return new Course({...base.data, docs, skills, modules: [...base.data.modules, personal]})
}
