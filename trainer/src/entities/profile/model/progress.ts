import {api, ApiError, message} from '../../../shared/api'
import {checkLearningSize, reconcileLearning, sameStages, updateProject, type LearningCatalog, type ProjectAction} from './learning'
import {blank, type StudyEvent, type Evidence, type Assessment, type Profile, type Version, type Work} from './profile'

export type Snapshot = {profile: Profile; revision: number}
type Change = Partial<Pick<Profile, 'current'|'settings'|'read'|'learning'>> & {
  tasks?: Record<string, Work|null>; practices?: Record<string, Assessment[]|null>
}

function patchMap<T>(old: Record<string, T>, diff: Record<string, T|null> = {}) {
  const result = {...old}
  for (const [k, v] of Object.entries(diff)) {
    if (v === null || v === false) delete result[k]
    else result[k] = v
  }
  return result
}

function merge(a: Change, b: Change): Change {
  return {...a, ...b, read: {...a.read, ...b.read}, tasks: {...a.tasks, ...b.tasks},
    practices: {...a.practices, ...b.practices}}
}

// Acknowledged revisions are assigned just before sending. Keystrokes arriving
// during an in-flight request go in the next batch, even across task switches.
export class Progress {
  private listeners = new Set<() => void>()
  private revision: number
  private pending?: Change
  private active?: Promise<void>
  private timer?: number
  private snapshot: {profile: Profile; dirty: boolean; error: string; conflict: boolean}
  private replacing = false

  private resolve?: (profile:Profile) => LearningCatalog

  constructor(data: Snapshot, resolve?: (profile:Profile) => LearningCatalog) {
    this.revision = data.revision
    this.resolve = resolve
    const profile = this.reconcile(data.profile)
    this.snapshot = {profile, dirty: !!this.pending, error: '', conflict: false}
    if (this.pending) this.timer = setTimeout(() => void this.flush(), 0)
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {this.listeners.delete(listener)}
  }
  state = () => this.snapshot
  get value() { return this.snapshot.profile }
  get savedRevision() { return this.revision }
  get(id: string) { return this.value.tasks[id] ?? blank(id) }

  private publish(profile: Profile, dirty: boolean, error = '', conflict = false) {
    this.snapshot = {profile, dirty, error, conflict}
    this.listeners.forEach(f => f())
  }

  change(diff: Change, delay = 0) {
    if (this.replacing) return
    const p = this.value
    this.pending = merge(this.pending ?? {}, diff)
    this.publish({...p, learning:diff.learning ?? p.learning, current: diff.current ?? p.current, settings: diff.settings ?? p.settings,
      tasks: diff.tasks ? patchMap(p.tasks, diff.tasks) : p.tasks,
      read: diff.read ? patchMap(p.read, diff.read) : p.read,
      practices: diff.practices ? patchMap(p.practices, diff.practices) : p.practices,
    }, true, this.snapshot.error, this.snapshot.conflict)
    clearTimeout(this.timer)
    if (!this.snapshot.conflict) this.timer = setTimeout(() => void this.flush(), delay)
  }

  // Only process a validated snapshot with no local edits. Never publish an
  // obsolete goal or defense, even briefly during an import.
  private reconcile(profile:Profile):Profile {
    if (!profile.learning || !this.resolve) return profile
    const learning = reconcileLearning(profile.learning,this.resolve(profile))
    if (learning === profile.learning) return profile
    this.pending = {learning}
    return {...profile,learning}
  }

  project(project:string, stage:string, action:ProjectAction, delay = 0) {
    if (action.type === 'defend' && this.resolve) {
      const target = this.resolve(this.value).projects.find(item => item.id === project)
      if (!target || !sameStages(target.stages,action.required)) {
        throw Error('Проверь, что в защиту включены все этапы проекта.')
      }
    }
    const learning = updateProject(this.value.learning,project,stage,action)
    checkLearningSize(this.value,learning)
    this.change({learning},delay)
  }

  update(id: string, fields: Partial<Work>, delay = 0) {
    const w = {...this.get(id), ...fields, updated: Date.now()}
    this.change({tasks: {[id]: w}}, delay)
  }

  edit(id: string, code: string) {
    if (this.get(id).code !== code) this.update(id, {code, done: false}, 400)
  }

  study(id: string, event: StudyEvent, fields:Partial<Work> = {}) {
    const previous = this.get(id).study ?? []
    const at = Math.max(event.at,(previous[0]?.at ?? 0)+1)
    const stamp = event.interval ? {at,due:at + event.interval * 86_400_000} : {at}
    const kept = previous.slice(0,99)
    const rating = !event.interval && previous.find(e => e.interval)
    if (rating && !kept.includes(rating)) kept[kept.length-1] = rating
    this.update(id,{...fields,study:[{...event,...stamp}, ...kept]})
  }

  observe(id: string, value: Evidence) {
    const task = this.get(id)
    value = {...value,at:Math.max(value.at,(task.study?.[0]?.at ?? 0)+1)}
    const old = task.evidence ?? []
    const evidence = [value, ...old.filter(e => e.input !== value.input || e.part !== value.part)]
    const {at,answer,detail,part,input,query,version,status:result} = value
    this.study(id,{kind:'trial',at,answer,detail,part,input,query,version,result,separate:value.separate},{evidence:evidence.slice(0,96)})
  }

  recordCompletion(key: string) {
    const settings = this.value.settings
    const counts = settings.completionCounts ?? {}
    const hits = counts[key] ?? 0
    // Match the profile limits even when a backup already contains old entries.
    if (hits >= 1_000_000 || (!hits && Object.keys(counts).length >= 2048)) return
    this.change({settings: {...settings, completionCounts: {...counts, [key]: hits + 1}}}, 400)
  }

  record(id: string, version: Omit<Version, 'at'>, fields: Partial<Work> = {}) {
    const prev = this.get(id).history
    const v = {at: Date.now(), ...version}
    const same = v.kind !== 'review' && v.kind === prev[0]?.kind && v.code === prev[0].code
    this.update(id, {...fields, history: [v, ...prev.slice(same ? 1 : 0)].slice(0, 20)})
  }

  private async drain() {
    while (this.pending) {
      const batch = this.pending
      this.pending = undefined
      try {
        const ack = await api<{revision: number}>('save', {revision: this.revision, ...batch})
        this.revision = ack.revision
      } catch (e) {
        this.pending = merge(batch, this.pending ?? {})
        // A stale revision cannot be retried. Keep this tab's changes available for export.
        this.publish(this.value, true, message(e), e instanceof ApiError && e.status === 409)
        return
      }
    }
    this.publish(this.value, false)
  }

  flush() {
    if (!this.active && this.pending && !this.snapshot.conflict) {
      this.active = this.drain().finally(() => {this.active = undefined})
    }
    return this.active ?? Promise.resolve()
  }

  async replace(profile: Profile) {
    if (this.replacing) throw new Error('Сохранение уже выполняется.')
    this.replacing = true
    try {
      await this.flush()
      if (this.snapshot.dirty) throw new Error(this.snapshot.error || 'Остались несохранённые изменения.')
      // Validate the import server-side before using it anywhere in the UI.
      const canonical = await api<Snapshot>('save', {revision: this.revision, replace: profile})
      this.revision = canonical.revision
      const restored = this.reconcile(canonical.profile)
      this.publish(restored, !!this.pending)
    } finally { this.replacing = false }
    await this.flush()
  }
}
