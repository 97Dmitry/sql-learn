import type {Course, Exercise, Skill, TrialPart} from '../../../entities/course'
import type {Evidence, Profile, StudyEvent, Verdict} from '../../../entities/profile'

type Rating = 'independent'|'difficult'|'assisted'
type Interval = 1|3|7
export type SkillState = {
  skill: Skill
  level: 'new'|'started'|'difficult'|'independent'|'confirmed'
  reason: string
  attempts: number
  independent: number
  matched: number
  total: number
  last?: number
  lastRating?: Rating
  due?: number
  interval?: Interval
  trouble?: string
  control: string
}
export type Suggestion = {
  state: SkillState
  task: string
  reason: string
  kind: 'required'|'due'|'practice'|'control'
  minutes: number
}

const day = 86_400_000

// Only an explicit rating sets a due date. Neither viewing nor missing a
// session advances the interval. A task shared by several skills uses the
// shortest proposed interval, including one day for a newly encountered skill.
export function schedule(states: SkillState[], task: string, kind: Rating, at: number) {
  const relevant = states.filter(s => s.skill.tasks.includes(task))
  let interval: Interval = 1
  if (kind === 'independent' && relevant.length && relevant.every(s => s.interval && s.lastRating === 'independent')) {
    interval = relevant.some(s => s.interval === 1) ? 3 : 7
  }
  return {interval, due: at + interval * day}
}

type Issue = {at: number; reason: string}
type Trial = Pick<Evidence, 'at'|'answer'|'version'|'part'|'input'|'status'|'separate'|'query'>
type Feedback = {at: number; code: string; item: Verdict['items'][number]}

function checks(parts: TrialPart[], evidence: Evidence[], events: StudyEvent[], now: number) {
  const trials: Trial[] = []
  let total = 0
  for (const part of parts) {
    if (part.kind === 'rows') total += part.inputs.filter(t => t.rules?.length).length
  }

  // Old profiles have only the last evidence per input. The history added in
  // 1.7 can contain the very same run, plus attempts against older answers.
  const seen = new Set<string>()
  function add(trial: Trial) {
    const key = [trial.at, trial.part, trial.input, trial.version, trial.answer].join('/')
    if (trial.at > now || seen.has(key) || !parts[trial.part]?.inputs[trial.input]) return
    seen.add(key)
    trials.push(trial)
  }
  for (const e of evidence) add(e)
  for (const e of events) {
    if (e.kind === 'trial') {
      add({at:e.at, answer:e.answer, part:e.part, input:e.input, version:e.version, status:e.result, query:e.query, separate:e.separate})
    }
  }
  trials.sort((a,b) => b.at-a.at)
  const latest = trials[0]
  const lastAnswer = events.find(e => e.kind === 'revision' || e.interval !== undefined)
  const answer = latest && (!lastAnswer || latest.at > lastAnswer.at) ? latest.answer : lastAnswer?.answer ?? events[0]?.answer
  const issues: Issue[] = []
  const slots = new Set<string>()
  let matched = 0
  let observed = false
  let completeAt = 0
  let copied = false
  const queries = new Map<number,string>()
  for (const trial of trials) {
    const {at, part, input, status} = trial
    const key = part + '/' + input
    if (slots.has(key) || trial.version !== latest.version) continue
    slots.add(key)
    if (status === 'mismatch' || status === 'error') {
      const problem = status === 'error' ? 'Проверка завершилась ошибкой' : 'Обнаружено расхождение'
      issues.push({at, reason:problem + '. Проверь часть ' + (part+1) + ', вариант ' + (input+1) + '.'})
    }
    if (trial.answer !== answer) continue
    if (parts[part].kind === 'lab' && status === 'manual') observed = true
    if (status === 'match' && parts[part].kind === 'rows' && parts[part].inputs[input].rules?.length) {
      // A selected fragment can be a valid trial, but a modified copy
      // does not confirm the entire submitted text. Fixed inputs are the
      // exception: the instructions explicitly ask for different constants.
      const adapted = parts[part].adapt && input > 0
      if (!adapted) {
        if (queries.has(part) && queries.get(part) !== trial.query) {
          copied = true
          continue
        }
        if (trial.separate) copied = true
        queries.set(part,trial.query)
      }
      matched++
      completeAt = Math.max(completeAt, at)
    }
  }
  const complete = total > 0 && matched === total && !copied &&
    parts.every(p => p.kind === 'rows' && p.inputs.every(t => t.rules?.length))
  return {answer, issues, matched, total, complete, completeAt, copied, observed, count:trials.length, last:latest?.at}
}

function summarize({task, practice}: Exercise, profile: Profile, now: number) {
  const work = profile.tasks[task.id]
  const events = work?.study?.filter(e => e.at <= now) ?? []
  const ratings = events.filter((e): e is StudyEvent & {kind:Rating} =>
    e.kind === 'independent' || e.kind === 'difficult' || e.kind === 'assisted')
  const rating = ratings[0]
  const independent = ratings.filter(e => e.kind === 'independent').length
  const history = work?.history.filter(v => v.at <= now && ['run','error','match','mismatch','review'].includes(v.kind)) ?? []
  const reviews: Feedback[] = []
  for (const v of history) {
    const item = v.review?.items.find(i => i.id === task.id)
    if (item) reviews.push({at:v.at, code:v.code, item})
  }
  for (const assessment of profile.practices[practice.id] ?? []) {
    if (assessment.at > now) continue
    const item = assessment.review.items.find(i => i.id === task.id)
    if (item) reviews.push({at:assessment.at, code:assessment.answers[task.id], item})
  }
  const review = reviews.sort((a,b) => b.at-a.at)[0]
  // A training draft can differ from the saved answer to the practice.
  // Long answers retain only their hash. Do not assign a draft review to them.
  const code = rating ? rating.code : work?.code
  const reviewed = review?.item.status === 'ok' && code !== undefined && review.code === code
  const parts = task.trials?.parts ?? []
  const checked = checks(parts, work?.evidence ?? [], events, now)
  const {answer, matched, total, complete, completeAt, copied} = checked
  const issues = checked.issues.filter(issue => !reviewed || issue.at >= review.at)
  const run = history.find(v => v.kind !== 'review')
  const resolvedAt = Math.max(complete ? completeAt : -1, reviewed ? review.at : -1)
  if (run && run.at > resolvedAt && (run.kind === 'error' || run.kind === 'mismatch')) {
    issues.push({at:run.at, reason:run.kind === 'error' ? 'Последний запуск завершился ошибкой.' : 'Результат запроса расходится с контрольной выборкой.'})
  }
  if (review && review.item.status !== 'ok' && !(complete && completeAt > review.at && review.code !== code)) {
    issues.push({at:review.at, reason:'В отзыве есть замечания. Проверь задание ' + task.id + '.'})
  }
  if (rating && rating.kind !== 'independent') {
    issues.push({at:rating.at, reason:rating.kind === 'difficult' ? 'Ты отметил, что задание вызвало трудности.' : 'Ты воспользовался помощью. Попробуй решить задание самостоятельно.'})
  }
  const issue = issues.sort((a,b) => b.at-a.at)[0]
  const lab = parts.some(p => p.kind === 'lab' && !p.optional)
  const observation = checked.observed || events.some(e => e.kind === 'observation' && e.answer === answer)
  const own = rating?.kind === 'independent' && rating.answer === answer && (!lab || observation)
  const confirmed = own && !issue && (complete || reviewed)
  const confirmedAt = confirmed ? Math.max(rating.at, resolvedAt) : undefined
  const attempts = ratings.length + checked.count + reviews.length + history.filter(v => v.kind !== 'review').length
  const last = [events[0]?.at, checked.last, history[0]?.at, review?.at]
    .filter((at): at is number => at !== undefined).sort((a,b) => b-a)[0]
  let reason = 'Пока нет данных'
  if (issue) reason = issue.reason
  else if (confirmed) reason = reviewed ? 'Самостоятельный ответ получил положительный отзыв.' : 'Результаты самостоятельного решения совпали на всех проверяемых наборах данных.'
  else if (lab && !observation && last !== undefined) reason = 'Запиши, что произошло на стенде. Одного прогноза недостаточно.'
  else if (own && copied) reason = 'Ты проверил копию запроса. Проверь и сам ответ в задании.'
  else if (own) reason = 'Ты отметил самостоятельное решение. Проверь все части ответа по критериям задания.'
  else if (reviewed) reason = 'В отзыве нет замечаний к заданию. Самостоятельное решение пока не отмечено.'
  else if (matched) reason = 'Есть совпадения при проверке по частям. Отдельно отметь самостоятельное решение.'
  else if (observation) reason = 'Наблюдение записано. Проверь выводы по критериям задания.'
  else if (!attempts && events[0]?.kind === 'comparison') reason = 'Ты сравнил два запроса. Проверь ответ по условиям задания.'
  else if (events[0]?.kind === 'revision') reason = 'Ты сохранил новую версию. Проверь её и отметь, как справился с заданием.'
  else if (last !== undefined) reason = 'Есть попытки. Реши задание самостоятельно и проверь ответ.'
  return {id:task.id, corrects:task.corrects, confirmedAt, last, attempts, matched, total, rating, independent, issue, own, confirmed, reason}
}

type Summary = ReturnType<typeof summarize>

// A retake only resolves the specific earlier tasks it addresses. Keep the
// original work, assessment and dates intact, even across nested retakes.
function unresolved(tasks: Summary[]) {
  const resolved = new Map<string, number>()
  // Linked tasks are appended to their parent skills in creation order.
  for (const task of [...tasks].reverse()) {
    const at = Math.max(task.confirmedAt ?? -1, resolved.get(task.id) ?? -1)
    if (at < 0) continue
    for (const id of task.corrects ?? []) resolved.set(id, Math.max(at, resolved.get(id) ?? -1))
  }
  return tasks.filter(t => t.issue && t.issue.at >= (resolved.get(t.id) ?? -1))
    .sort((a,b) => b.issue!.at - a.issue!.at)[0]
}

export function diagnose(course: Course, profile: Profile, now: number): SkillState[] {
  const summaries = new Map<string, Summary>()
  return course.skills.map(skill => {
    const tasks = skill.tasks.map(id => {
      if (!summaries.has(id)) summaries.set(id, summarize(course.byID.get(id)!, profile, now))
      return summaries.get(id)!
    })
    const recent = [...tasks].sort((a,b) => (b.last ?? -1) - (a.last ?? -1))
    const problem = unresolved(tasks)
    const latest = tasks.flatMap(t => t.rating ? [t.rating] : []).sort((a,b) => b.at-a.at)[0]
    const focus = problem ?? recent.find(t => t.confirmed) ?? recent.find(t => t.own) ?? recent[0]
    const level = problem ? 'difficult' : focus.confirmed ? 'confirmed' :
      focus.own ? 'independent' : focus.last !== undefined ? 'started' : 'new'
    const repeat = latest?.due !== undefined && latest.due <= now
    const alternate = tasks.find(t => t.id !== skill.practice && t.id !== skill.control && !t.own)
    let control = skill.control
    if (problem && problem.id !== skill.practice) control = problem.id
    else if (alternate && (problem || repeat || tasks.find(t => t.id === skill.control)?.own)) control = alternate.id
    return {
      skill, level, reason:focus.reason, last:recent[0].last,
      attempts:tasks.reduce((n,t) => n+t.attempts,0),
      independent:tasks.reduce((n,t) => n+t.independent,0),
      matched:tasks.reduce((n,t) => n+t.matched,0),
      total:tasks.reduce((n,t) => n+t.total,0),
      lastRating:latest?.kind, interval:latest?.interval, due:latest?.due, trouble:problem?.id, control,
    }
  })
}

// For a module, its own lessons are the target. Traverse through them to find
// external prerequisites, including those reached along several paths.
export function preparation(states: SkillState[], lessonIds: string[]) {
  const lessons = new Set(lessonIds)
  const byID = new Map(states.map(s => [s.skill.id,s]))
  const pending = states.filter(s => lessons.has(s.skill.lesson)).flatMap(s => s.skill.requires)
  const needed = new Set<string>()
  while (pending.length) {
    const id = pending.pop()!
    if (needed.has(id)) continue
    needed.add(id)
    pending.push(...(byID.get(id)?.skill.requires ?? []))
  }
  return states.filter(s => needed.has(s.skill.id) && !lessons.has(s.skill.lesson) &&
    s.level !== 'confirmed' && s.level !== 'independent')
}

function suggest(state: SkillState, kind: Suggestion['kind']): Suggestion {
  const {skill, trouble} = state
  const reason = {
    required:'Этот навык нужен для урока. ' + state.reason,
    due:'Пришло время повторить тему.',
    practice:state.level === 'new' ? 'Попробуй упражнение, чтобы оценить свои знания.' : state.reason,
    control:trouble ? trouble === state.control ? 'Вернись к заданию, которое вызвало трудности.' :
      'Примени то же правило в другом задании.' :
      state.control === skill.control ? 'Проверь, можешь ли ты решить задание самостоятельно.' :
        'Проверь навык на другом задании.',
  }[kind]
  const task = kind === 'control' ? state.control : trouble ?? skill.practice
  return {state, task, reason, kind, minutes:5}
}

export function recommendations(states: SkillState[], lessonId: string, now: number): Suggestion[] {
  const gaps = preparation(states, [lessonId])
  const required = new Set(gaps.map(s => s.skill.id))
  const due = states.filter(s => s.due !== undefined && s.due <= now && !required.has(s.skill.id))
    .sort((a,b) => a.due! - b.due!)
  if (gaps.length || due.length) return [
    ...gaps.map(s => suggest(s,'required')),
    ...due.map(s => suggest(s,'due')),
  ]
  return states.filter(s => s.skill.lesson === lessonId).map(s => suggest(s,'practice'))
}

export function daily(states: SkillState[], lessonId: string, now: number): Suggestion[] {
  const result: Suggestion[] = []
  for (const item of recommendations(states,lessonId,now)) {
    if (!result.some(step => step.task === item.task)) result.push(item)
    if (result.length === 3) break
  }
  if (result.length === 1) result[0].minutes = 10
  return result
}

export function controlWork(states: SkillState[], skillIds: Iterable<string>): Suggestion[] {
  const chosen = new Set(skillIds)
  return states.filter(s => chosen.has(s.skill.id)).map(s => suggest(s,'control'))
}
