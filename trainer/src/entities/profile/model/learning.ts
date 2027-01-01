export type LearningGoal = {kind:'skill'|'module'|'project'; id:string}
export type ProjectEvidence = {
  kind:'comparison'|'diagram'|'variant'|'steps'|'plan'|'postgres'|'journal'|'observation'|'check'
  text:string
}
export type ProjectVersion = {at:number; code:string; note:string; evidence:ProjectEvidence[]}
export type ProjectDraft = {code:string; note:string; updated:number; versions:ProjectVersion[]; done?:number}
export type ProjectWork = {
  stage:string; tasks:Record<string,ProjectDraft>; defense?:string; defended?:number; defenseStages?:string[]
  answers?:Record<string,string>
}
export type Learning = {
  goal?:LearningGoal; project?:string; stage?:string; projects?:Record<string,ProjectWork>
}

export type ProjectAction =
  | {type:'open'|'clear'}
  | {type:'edit'; code?:string; note?:string}
  | {type:'save'|'done'; evidence:ProjectEvidence[]}
  | {type:'restore'; at:number}
  | {type:'defense'; text:string}
  | {type:'answer'; metric:string; text:string}
  | {type:'defend'; required:string[]}

type RecordID = {id:string}
export type LearningCatalog = {
  modules:readonly RecordID[]; skills:readonly RecordID[]
  projects:readonly (RecordID & {stages:readonly RecordID[]})[]
}

export const projectLimits = {
  code:64<<10, note:16<<10, defense:64<<10, answer:256, answers:64, versions:20, evidence:32,
  text:1<<20, journal:8<<20, profile:48<<20,
} as const

const encoder = new TextEncoder()
const key = (s:string) => /^[a-z][a-z0-9-]{0,62}$/.test(s) && s !== 'constructor' && s !== 'prototype'
const present = (s:string) => !!s.trim()
function limit(value:string, max:number, name:string) {
  if (encoder.encode(value).length > max) throw Error(name + ' превышает ' + (max / 1024) + ' КиБ. Сократи текст.')
}

function stamp(now:number, previous = 0) {
  const at = Math.max(now,previous+1)
  if (!Number.isSafeInteger(at) || at < 1 || at >= 8_640_000_000_000_000) {
    throw Error('Проверь время создания версии.')
  }
  return at
}

function save(draft:ProjectDraft, evidence:ProjectEvidence[], done:boolean, now:number):ProjectDraft {
  if (!present(draft.code) && !present(draft.note)) throw Error('Добавь запрос или заметку об этапе.')
  if (done && !evidence.length) throw Error('Добавь результат проверки этапа.')
  if (evidence.length > projectLimits.evidence) throw Error('К версии можно приложить не больше 32 материалов.')
  for (const item of evidence) {
    if (!present(item.text)) throw Error('Заполни текст приложенного материала.')
    limit(item.text,item.kind === 'journal' ? projectLimits.journal : projectLimits.text,'Размер материала')
  }
  const {code,note,versions} = draft
  const head = versions[0]
  const same = head && head.code === code && head.note === note && head.evidence.length === evidence.length &&
    head.evidence.every((e,i) => e.kind === evidence[i].kind && e.text === evidence[i].text)
  if (same && (!done || draft.done)) return draft
  const at = stamp(now, draft.updated)
  const next = {at,code,note,evidence:evidence.map(({kind,text}) => ({kind,text}))}
  return {code,note,updated:at,done:done ? at : undefined,
    versions:same ? versions : [next,...versions.slice(0,projectLimits.versions-1)]}
}

export function updateProject(learning:Learning | undefined, project:string, stage:string,
  action:ProjectAction, now = Date.now()):Learning {
  if (!key(project) || !key(stage)) throw Error('Проверь название проекта и этапа.')
  const previous = learning?.projects?.[project]
  const work:ProjectWork = {...previous,stage,tasks:previous?.tasks ?? {}}
  const draft:ProjectDraft = work.tasks[stage] ?? {code:'',note:'',updated:0,versions:[]}
  function invalidate() {
    delete work.defended
    delete work.defenseStages
  }
  function replace(next?:ProjectDraft) {
    if (draft === next) return
    work.tasks = {...work.tasks}
    if (next) work.tasks[stage] = next
    else delete work.tasks[stage]
    invalidate()
  }
  switch (action.type) {
    case 'open': break
    case 'clear':
      replace()
      break
    case 'restore': {
      const version = draft.versions.find(v => v.at === action.at)
      if (!version) throw Error('Версия этапа не найдена.')
      replace({code:version.code,note:version.note,versions:draft.versions,updated:stamp(now,draft.updated)})
      break
    }
    case 'edit': {
      const code = action.code ?? draft.code, note = action.note ?? draft.note
      if (code === draft.code && note === draft.note) break
      limit(code,projectLimits.code,'Размер запроса')
      limit(note,projectLimits.note,'Размер заметки')
      replace({code,note,versions:draft.versions,updated:stamp(now,draft.updated)})
      break
    }
    case 'save': case 'done':
      replace(save(draft,action.evidence,action.type === 'done',now))
      break
    case 'answer': {
      const {metric,text} = action
      if (!key(metric)) throw Error('Проверь название показателя.')
      if (encoder.encode(text).length > projectLimits.answer) throw Error('Сократи ответ на контрольный пример до 256 байт.')
      if ((work.answers?.[metric] ?? '') === text) break
      const answers = {...work.answers}
      if (text) answers[metric] = text
      else delete answers[metric]
      const count = Object.keys(answers).length
      if (count > projectLimits.answers) throw Error('В одном проекте можно сохранить до 64 ответов на контрольные примеры.')
      if (count) work.answers = answers
      else delete work.answers
      invalidate()
      break
    }
    case 'defense':
      limit(action.text,projectLimits.defense,'Размер текста защиты')
      if (work.defense !== action.text) {
        work.defense = action.text
        invalidate()
      }
      break
    case 'defend': {
      if (!work.defense?.trim()) throw Error('Добавь текст защиты.')
      const required = new Set(action.required)
      if ((stage !== 'defense' && !required.has(stage)) || required.size !== action.required.length ||
        action.required.some(id => !work.tasks[id]?.done)) {
        throw Error('Сначала заверши все этапы проекта.')
      }
      const last = action.required.reduce((n,id) => Math.max(n,work.tasks[id].done ?? 0),0)
      work.defended = stamp(now,last)
      work.defenseStages = [...required]
    }
  }
  return {...learning,project,stage,projects:{...learning?.projects,[project]:work}}
}

export function sameStages(stages:readonly RecordID[], required?:string[]) {
  return required?.length === stages.length && stages.every(s => required.includes(s.id))
}

// Do not discard work when a later bundle renames a project or a stage.
// A defense requires all current stages and cannot survive a change of scope.
export function reconcileLearning(learning:Learning|undefined, catalog:LearningCatalog):Learning|undefined {
  if (!learning) return
  const {goal,project,stage,projects} = learning
  let next = learning
  if (goal) {
    const choices = goal.kind === 'module' ? catalog.modules : goal.kind === 'skill' ? catalog.skills : catalog.projects
    if (!choices.some(x => x.id === goal.id)) next = {...next,goal:undefined}
  }
  const active = catalog.projects.find(p => p.id === project)
  if (project && !active) next = {...next,project:undefined,stage:undefined}
  else if (stage && stage !== 'defense' && !active?.stages.some(s => s.id === stage)) next = {...next,stage:active?.stages[0]?.id}
  for (const [id,work] of Object.entries(projects ?? {})) {
    const item = catalog.projects.find(p => p.id === id)
    const selection = work.stage === 'defense' || item?.stages.some(s => s.id === work.stage) ? work.stage : item?.stages[0]?.id
    const complete = item && sameStages(item.stages,work.defenseStages) &&
      item.stages.every(s => work.tasks[s.id]?.done)
    if (selection && selection !== work.stage || work.defended && !complete) {
      const adjusted = {...work,stage:selection ?? work.stage,defended:complete ? work.defended : undefined,
        defenseStages:complete ? work.defenseStages : undefined}
      next = {...next,projects:{...next.projects,[id]:adjusted}}
    }
  }
  return next
}

// Go encodes HTML-sensitive characters and line separators as Unicode
// escapes. Cache immutable parts to avoid re-encoding old evidence on input.
const sizes = new WeakMap<object,number>()
function size(value:unknown):number {
  if (typeof value !== 'object' || value === null) {
    const text = JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, '\\u0000')
    return encoder.encode(text).length
  }
  const cached = sizes.get(value)
  if (cached !== undefined) return cached
  let n = 2, comma = 0
  for (const [key,item] of Object.entries(value)) {
    if (item === undefined) continue
    n += comma + (Array.isArray(value) ? 0 : size(key)+1) + size(item)
    comma = 1
  }
  sizes.set(value,n)
  return n
}

export function checkLearningSize(profile:object, learning:Learning) {
  if (size({revision:Number.MAX_SAFE_INTEGER,profile:{...profile,learning}}) > projectLimits.profile) {
    throw Error('Размер профиля превысит 48 МиБ. Скачай копию и сократи материалы проекта.')
  }
}
