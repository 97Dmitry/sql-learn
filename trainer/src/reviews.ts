import {useSyncExternalStore} from 'react'
import {api, bytes, message, type Progress, type Settings, type Status, type Verdict, type Work} from './profile'
import type {Run} from './Results'
import type {LessonRequest, Unit} from './personal'

export type Model = {
  model: string; displayName: string; description: string; isDefault: boolean; defaultReasoningEffort: string
  supportedReasoningEfforts: {reasoningEffort: string; description: string}[]
}
type Connection = {
  status: Status; models: Model[]; transient: boolean; warning?: string
  login?: {verificationUrl: string; userCode: string}
}
type State = Partial<Connection> & {
  loading?: boolean; authError?: string; busy?: string; error?: string; last?: string
}

export function choice(settings: Settings, models: Model[] = []) {
  const model = settings.model ? models.find(m => m.model === settings.model) : models.find(m => m.isDefault) ?? models[0]
  const levels = model?.supportedReasoningEfforts ?? []
  const effort = settings.effort || model?.defaultReasoningEffort || ''
  const valid = !!model && (!effort || levels.some(l => l.reasoningEffort === effort))
  return {model, levels, effort, valid, label: valid ? [model.displayName, effort].filter(Boolean).join(' · ') : 'Выбери модель и effort'}
}

export function outputFor(run?: Run) {
  if (!run || run.partial) return ''
  const {error, grids} = run.answer
  const grid = grids.at(-1)
  if (!error && !grid) return ''
  const result = JSON.stringify(error ?? {
    command: grid!.command, count: grid!.count, columns: grid!.columns, sample: grid!.rows.slice(0, 8),
  })
  return bytes(result) <= 8192 ? result : Array.from(result).slice(0, 2000).join('') + '…'
}

// Reviews outlive tab and exercise switches. The submitted snapshot is kept
// separate; feedback for old SQL must never mark a subsequent edit as correct.
export class Reviews {
  private snapshot: State = {}
  private request?: AbortController
  private listeners = new Set<() => void>()
  constructor(private store: Progress) {}
  state = () => this.snapshot
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {this.listeners.delete(listener)}
  }
  private publish(update: State) {
    this.snapshot = {...this.snapshot, ...update}
    this.listeners.forEach(f => f())
  }
  async refresh(action?: 'login'|'cancel'|'logout') {
    if (this.request || this.snapshot.loading) return
    const pending = this.snapshot.login
    this.publish({loading: true, authError: ''})
    try {
      const result = await api<Connection>(action ? `codex/${action}` : 'codex', action ? {} : undefined)
      const expired = pending && !action && !result.login && result.status === 'login'
      this.publish({...result, login: result.login, loading: false, models: result.login ? this.snapshot.models : result.models,
        authError: result.warning ?? (expired ? 'Вход не завершён. Запроси новый код.' : '')})
    } catch (e) {
      this.publish({loading: false, status: action ? this.snapshot.status : 'unavailable', authError: message(e)})
    }
  }
  cancel() {
    this.request?.abort()
  }
  async generate(request: LessonRequest) {
    if (this.request || this.snapshot.loading) throw new Error('Codex занят. Дождись окончания предыдущего запроса.')
    const controller = new AbortController()
    this.request = controller
    this.publish({busy: 'урок'})
    try {
      await this.store.flush()
      if (this.store.state().error) throw new Error('Не удалось сохранить профиль. Материалы не отправлены.')
      return await api<Unit>('lesson', {...request, revision: this.store.savedRevision}, controller.signal)
    } finally {
      this.request = undefined
      this.publish({busy: undefined})
    }
  }
  async check(id: string, answers: Record<string, string>, output: string, model: string, effort: string) {
    if (this.request || this.snapshot.loading) return false
    const {store} = this
    const controller = new AbortController()
    this.request = controller
    this.publish({busy: id, error: '', last: id})
    try {
      await store.flush()
      if (store.state().error) throw new Error('Сначала сохрани черновики. Проверка не отправлена.')
      const review = await api<Verdict>('review', {id, answers, output, model, effort, revision: store.savedRevision}, controller.signal)
      if (controller.signal.aborted) return false
      if (Object.hasOwn(answers, id)) {
        const code = answers[id]
        store.record(id, {kind: 'review', code, review},
          store.get(id).code === code ? {done: review.items[0].status === 'ok'} : {})
      } else {
        const old = store.value.practices[id] ?? []
        const entry = {at: Math.max(Date.now(), (old[0]?.at ?? 0) + 1), answers, review}
        const tasks: Record<string, Work> = {}
        for (const item of review.items) {
          const work = store.get(item.id)
          if (work.code === answers[item.id]) tasks[item.id] = {...work, done: item.status === 'ok'}
        }
        const linked = new Set(store.value.units?.filter(u => u.from === id).map(u => u.attemptAt))
        const history = [entry, ...old].filter((a,i) => i < 5 || linked.has(a.at))
        store.change({tasks, practices: {[id]: history}})
      }
      await store.flush()
      return true
    } catch (e) {
      this.publish({error: controller.signal.aborted ?
        'Запрошена отмена. Повторной отправки не будет. Уже начатая проверка могла использовать лимит Codex.' : message(e)})
      return false
    } finally {
      this.request = undefined
      this.publish({busy: undefined})
    }
  }
}
export function useReviews(reviews: Reviews) {
  return useSyncExternalStore(reviews.subscribe, reviews.state)
}
