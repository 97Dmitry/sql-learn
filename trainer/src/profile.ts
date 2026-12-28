import {useSyncExternalStore} from 'react'
import {example} from './course'
import type {Unit} from './personal'

export type Settings = {
  theme: 'light' | 'dark' | 'system'; fontSize: number; wrap: boolean; suggest: boolean; indent: 2 | 4
  model: string; effort: string
}
export type Verdict = {
  model?: string; effort?: string
  feedback: string; next: string; blockers: string[]; scores: number[]
  items: {id: string; status: 'ok' | 'revise' | 'unclear'; note: string}[]
}
export type Version = {
  at: number; code: string; kind: 'save'|'run'|'error'|'review'|'restore'|'reset'|'match'|'mismatch'
  summary?: string; review?: Verdict
}
export type Assessment = {at: number; review: Verdict; answers: Record<string, string>}
export type Work = {code: string; star: boolean; done: boolean; updated: number; history: Version[]}
export type Profile = {
  format: 1; current: string; settings: Settings; read: Record<string, boolean>
  tasks: Record<string, Work>; practices: Record<string, Assessment[]>
  units?: Unit[]
}
type Snapshot = {profile: Profile; revision: number}
type Change = Partial<Pick<Profile, 'current'|'settings'|'read'>> & {
  tasks?: Record<string, Work|null>; practices?: Record<string, Assessment[]|null>
}
export type Status = 'ready' | 'missing' | 'login' | 'unavailable'
export const score = (v: Verdict) => v.scores.reduce((s, n) => s + n, 0)
export const passed = (v: Verdict) => score(v) >= 70 && !v.blockers.length && !v.items.some(i => i.status === 'unclear')
export const initial = (id: string) => id === 'warmup' ? example : ''
export const blank = (id: string): Work => ({code: initial(id), star: false, done: false, updated: 0, history: []})
export const bytes = (s: string) => new TextEncoder().encode(s).byteLength
export const message = (e: unknown) => e instanceof Error ? e.message : 'Ошибка локального сервера.'

const key = new URLSearchParams(location.hash.slice(1)).get('key')
if (key) {
  history.replaceState(null, '', location.pathname)
  try { sessionStorage.setItem('sql-learn', key) } catch { /* a private tab may disable storage */ }
}
function access() {
  try { return key || sessionStorage.getItem('sql-learn') } catch { return key }
}

export async function api<T>(route: string, value?: unknown, signal?: AbortSignal): Promise<T> {
  const body = value === undefined ? undefined : JSON.stringify(value)
  let response: Response
  try {
    response = await fetch(`/api/${route}`, {
      headers: {Authorization: `Bearer ${access() ?? ''}`, 'Content-Type': 'application/json'},
      method: body ? 'POST' : 'GET', body, signal,
      keepalive: (route === 'save' || route === 'lab/disconnect') && !!body && bytes(body) < 60000,
    })
  } catch {
    throw new Error(signal?.aborted ? 'Запрос отменён.' : 'Нет связи с SQL Learn. Проверь, запущен ли сервер.')
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || `Ответ сервера: ${response.status}`)
  }
  return response.json()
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
  private snapshot: {profile: Profile; dirty: boolean; error: string}
  private replacing = false

  constructor(data: Snapshot) {
    this.revision = data.revision
    this.snapshot = {profile: data.profile, dirty: false, error: ''}
    window.addEventListener('beforeunload', event => {
      if (!this.snapshot.dirty) return
      void this.flush()
      event.preventDefault()
      event.returnValue = true
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.pending) void this.flush()
    })
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {this.listeners.delete(listener)}
  }
  state = () => this.snapshot
  get value() { return this.snapshot.profile }
  get savedRevision() { return this.revision }
  get(id: string) { return this.value.tasks[id] ?? blank(id) }

  private publish(profile: Profile, dirty: boolean, error = '') {
    this.snapshot = {profile, dirty, error}
    this.listeners.forEach(f => f())
  }

  change(diff: Change, delay = 0) {
    if (this.replacing) return
    const p = this.value
    this.pending = merge(this.pending ?? {}, diff)
    this.publish({...p, current: diff.current ?? p.current, settings: diff.settings ?? p.settings,
      tasks: diff.tasks ? patchMap(p.tasks, diff.tasks) : p.tasks,
      read: diff.read ? patchMap(p.read, diff.read) : p.read,
      practices: diff.practices ? patchMap(p.practices, diff.practices) : p.practices,
    }, true, this.snapshot.error)
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(() => void this.flush(), delay)
  }

  update(id: string, fields: Partial<Work>, delay = 0) {
    const w = {...this.get(id), ...fields, updated: Date.now()}
    this.change({tasks: {[id]: w}}, delay)
  }

  edit(id: string, code: string) {
    if (this.get(id).code !== code) this.update(id, {code, done: false}, 400)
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
        this.publish(this.value, true, message(e))
        return
      }
    }
    this.publish(this.value, false)
  }

  flush() {
    if (!this.active && this.pending) {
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
      this.publish(canonical.profile, false)
    } finally { this.replacing = false }
  }
}

export function useProgress(store: Progress) {
  return useSyncExternalStore(store.subscribe, store.state)
}

export function download(filename: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], {type: `${type};charset=utf-8`}))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function backup(profile: Profile) {
  download(`SQL-Learn-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(profile), 'application/json')
}
