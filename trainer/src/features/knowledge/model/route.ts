import type {Course, Project} from '../../../entities/course'
import type {LearningGoal, Profile} from '../../../entities/profile'
import type {SkillState} from './study'

export type RouteStep = {
  kind: 'review'|'difficulty'|'prepare'|'practice'|'control'|'stage'|'defense'|'resume'
  title: string
  reason: string
  task?: string
  state?: SkillState
  project?: string
  stage?: string
  due?: number
}

export type LearningRoute = {
  goal: LearningGoal
  title: string
  steps: RouteStep[]
  upcoming: RouteStep[]
  resume?: RouteStep
  complete: boolean
  total: number
  finished: number
}

// Only the assessment of this particular task can be addressed by its retake.
// withPersonal appends retakes after their source, even across several rounds.
function retry(course: Course, state: SkillState) {
  let task = state.trouble
  if (!task) return
  const linked = new Set([task])
  for (const id of state.skill.tasks) {
    if (course.byID.get(id)?.task.corrects?.some(parent => linked.has(parent))) {
      linked.add(id)
      task = id
    }
  }
  return task
}

function studyStep(course: Course, profile: Profile, state: SkillState, review: boolean, neededBy?: string): RouteStep {
  const {skill, trouble, due, level} = state
  const practice = retry(course, state)
  const kind = review ? 'review' : trouble ? 'difficulty' : neededBy ? 'prepare' :
    level === 'independent' ? 'control' : 'practice'
  const task = practice ?? (review || kind === 'control' ? state.control : skill.practice)
  const notes: string[] = []
  if (neededBy) notes.push('Этот навык нужен для темы «' + neededBy + '».')
  if (trouble) {
    notes.push(state.reason)
    if (task !== trouble) notes.push('Задание пересдачи поможет исправить ошибку в задании ' + trouble + '.')
  } else if (review) {
    notes.push('Повтори тему по расписанию. Проверь себя на контрольном задании.')
  } else if (level === 'new') {
    if (skill.prerequisites) notes.push(skill.prerequisites)
    if (profile.read[skill.chapter]) notes.push('Ты уже прочитал главу.')
    notes.push('Пока нет данных о решении. Выполни упражнение для начальной проверки.')
  } else {
    notes.push(state.reason)
    if (kind === 'control') notes.push('Проверь навык на контрольном задании.')
  }
  return {kind, title:skill.title, state, task, due, reason:notes.join(' ')}
}

function taskResume(profile: Profile, states: SkillState[]): RouteStep | undefined {
  let latest = -1
  let resume: RouteStep | undefined
  for (const state of states) {
    for (const task of state.skill.tasks) {
      const work = profile.tasks[task]
      if (!work || work.done || !work.code.trim() ||
        state.level === 'confirmed' && (state.last ?? 0) >= work.updated) continue
      const current = profile.current === task
      if (current || work.updated > latest) {
        latest = work.updated
        resume = {kind:'resume', state, task, title:task === 'warmup' ? 'Разминка' : 'Задание ' + task,
          reason:'Продолжи работу с сохранённого текста.'}
        if (current) return resume
      }
    }
  }
  return resume
}

function projectRoute(project: Project, profile: Profile, steps: RouteStep[], add: (id:string) => void) {
  const learning = profile.learning
  const work = learning?.projects?.[project.id]
  const current = learning?.project === project.id ? learning?.stage ?? work?.stage : work?.stage
  const pending = project.stages.filter(stage => !work?.tasks[stage.id]?.done)
  const total = project.stages.length
  const finished = total - pending.length
  const complete = !!work?.defended && finished === total
  let resume: RouteStep | undefined
  for (const stage of pending) {
    for (const id of stage.skills) add(id)
    const draft = work?.tasks[stage.id]
    const reason = draft?.code.trim() || draft?.note.trim() ? 'У тебя остался черновик этапа. Сверь результат с условиями проверки.' :
      'Примени навыки из подготовительных заданий. Проверь результат по критериям этапа.'
    const item: RouteStep = {kind:'stage', title:stage.title, project:project.id, stage:stage.id, reason}
    steps.push(item)
    if (!resume || stage.id === current) resume = item
  }
  if (!complete) {
    const defense: RouteStep = {kind:'defense', title:'Защита проекта', project:project.id, stage:'defense',
      reason:pending.length ? 'После всех этапов обоснуй решение и покажи результаты проверок.' :
        work?.defense?.trim() ? 'Все этапы завершены. Продолжи подготовку защиты с сохранённого текста.' :
        'Все этапы завершены. Покажи результаты проверок и обоснуй решение.'}
    steps.push(defense)
    resume ??= defense
  }
  return {resume, complete, total, finished}
}

// states is the current diagnose(course, profile, now) snapshot. Recompute the
// route on a goal, catalog, profile or date change. No cursor advances on read.
export function buildRoute(course: Course, profile: Profile, states: SkillState[], now: number,
  goal = profile.learning?.goal): LearningRoute | undefined {
  if (!goal) return
  const byID = new Map(states.map(state => [state.skill.id, state]))
  const project = goal.kind === 'project' ? course.data.projects.find(p => p.id === goal.id) : undefined
  const module = goal.kind === 'module' ? course.data.modules.find(m => m.id === goal.id) : undefined
  const skill = goal.kind === 'skill' ? byID.get(goal.id)?.skill : undefined
  const title = project?.title ?? module?.title ?? skill?.title
  if (!title) return

  const lessons = new Set(module?.lessons.map(l => l.id))
  const target = new Set(project ? project.stages.flatMap(stage => stage.skills) : skill ? [skill.id] :
    states.filter(s => lessons.has(s.skill.lesson)).map(s => s.skill.id))
  const active = project ? new Set(project.stages.filter(s => !profile.learning?.projects?.[project.id]?.tasks[s.id]?.done)
    .flatMap(s => s.skills)) : target
  if (!target.size || [...target].some(id => !byID.has(id))) return

  // Keep the immediate dependency in the explanation, not just the final goal.
  // Postorder puts gaps before the topics that need them and joins shared paths.
  const relevant = new Set<string>()
  const required = new Map<string, string>()
  function visit(id:string) {
    if (relevant.has(id)) return
    const state = byID.get(id)
    if (!state) return
    relevant.add(id)
    for (const parent of state.skill.requires) {
      visit(parent)
      if (byID.has(parent) && !required.has(parent)) required.set(parent, state.skill.title)
    }
  }
  for (const id of active) visit(id)
  for (const id of target) relevant.add(id)

  const steps: RouteStep[] = []
  const upcoming: RouteStep[] = []
  const placed = new Set<string>()
  function add(id:string, review = false) {
    if (placed.has(id)) return
    const state = byID.get(id)!
    placed.add(id)
    if (!review && state.level === 'confirmed') return
    steps.push(studyStep(course, profile, state, review, state.level === 'independent' ? undefined : required.get(id)))
  }

  for (const id of required.keys()) {
    const {level, due} = byID.get(id)!
    if (level !== 'independent' && level !== 'confirmed') add(id, due !== undefined && due <= now)
  }
  const dated = states.filter(s => relevant.has(s.skill.id) && s.due !== undefined).sort((a,b) => a.due! - b.due!)
  for (const state of dated) {
    if (state.due! <= now) add(state.skill.id, true)
    else upcoming.push(studyStep(course, profile, state, true))
  }
  const base = {goal, title, steps, upcoming}
  if (project) return {...base, ...projectRoute(project, profile, steps, add)}

  const direct = states.filter(s => target.has(s.skill.id))
  for (const state of direct) if (state.trouble) add(state.skill.id)
  for (const id of target) add(id)
  const finished = direct.filter(s => s.level === 'confirmed').length
  const resume = taskResume(profile, states.filter(s => relevant.has(s.skill.id)))
  return {...base, resume, total:target.size, finished, complete:finished === target.size}
}
