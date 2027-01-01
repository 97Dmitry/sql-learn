import {Timeline} from '../../../shared/transactions'
import type {Answer, Table} from '../../../shared/sql'
import type {Ready, Request, WorkerMessage} from './protocol'

export type DatabaseStatus = {phase: 'loading'|'busy'|'ready'|'failed'; info?: Ready; error?: string; extra?: Table[]}

// One query at a time. A worker can be terminated even if PostgreSQL is
// blocked inside synchronous WebAssembly. No external server is involved.
export class Database {
  private worker?: Worker
  private finish?: (answer: Answer) => void
  private timeout?: number
  private status: DatabaseStatus = {phase: 'loading'}
  private listeners = new Set<() => void>()
  readonly journal = new Timeline('sandbox')
  sandbox = false
  private generation = 0
  get source() {
    return `PGlite №${this.generation} · ${this.sandbox ? 'Песочница' : 'Только чтение'}`
  }

  constructor() {this.start()}
  state = () => this.status
  subscribe = (subscriber: () => void) => {
    this.listeners.add(subscriber)
    return () => {this.listeners.delete(subscriber)}
  }
  private publish(next: DatabaseStatus) {
    this.status = next
    this.listeners.forEach(f => f())
  }
  private release(message: string) {
    window.clearTimeout(this.timeout)
    if (this.sandbox) {
      if (this.finish) this.journal.cancel('sandbox')
      this.journal.disconnect('sandbox', !!this.finish)
    }
    this.worker?.terminate()
    this.worker = undefined
    this.finish?.({error: {message}, grids: [], elapsed: 0, notices: []})
    this.finish = undefined
  }
  private fail(message: string) {
    this.release(message)
    this.publish({phase: 'failed', error: message})
  }
  start(sandbox = this.sandbox, reason = 'Выполнение прервано. Временная база пересоздана.') {
    this.release(reason)
    this.generation++
    this.sandbox = sandbox
    this.publish({phase: 'loading'})
    try {
      const worker = new Worker(new URL('./postgres.worker.ts', import.meta.url), {type: 'module'})
      this.worker = worker
      this.timeout = window.setTimeout(() => this.fail('База не загрузилась за минуту. Проверь, хватает ли оперативной памяти, и перезапусти базу.'), 60000)
      worker.onerror = e => {
        if (this.worker === worker) this.fail(e.message || 'Не удалось загрузить модуль PostgreSQL.')
      }
      worker.onmessage = ({data}: MessageEvent<WorkerMessage>) => {
        if (this.worker !== worker) return
        window.clearTimeout(this.timeout)
        if ('fatal' in data) return this.fail(data.fatal)
        if ('ready' in data) {
          if (this.sandbox) this.journal.connect('sandbox', data.ready.pid)
          return this.publish({phase: 'ready', info: data.ready})
        }
        if (this.sandbox) this.journal.finish('sandbox', {...data.answer, transaction:data.transaction})
        this.finish?.(data.answer)
        this.finish = undefined
        this.publish({phase: 'ready', info: this.status.info, extra: data.answer.tables ?? this.status.extra})
      }
    } catch {
      this.fail('Браузер не разрешил запустить локальный PostgreSQL.')
    }
  }
  run(sql: string): Promise<Answer> {
    const worker = this.worker
    if (!worker || this.status.phase !== 'ready') throw new Error('Дождись, пока база будет готова к работе.')
    this.publish({...this.status, phase: 'busy'})
    return new Promise(resolve => {
      this.finish = resolve
      const seconds = this.sandbox ? 60 : 15
      this.timeout = window.setTimeout(() => {
        this.start(this.sandbox, `Запрос не завершился за ${seconds} с. Тренажёр остановил его и создал временную базу заново.`)
      }, seconds * 1000)
      if (this.sandbox) this.journal.send('sandbox',sql)
      worker.postMessage({sql, sandbox: this.sandbox} satisfies Request)
    })
  }
}
