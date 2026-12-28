import type {Table} from './course'
import type {Signature} from './sqlHelp'

export type Cell = string | null
export type Grid = {
  columns: {name: string; type: string}[]
  rows: Cell[][]
  count: number
  command: string
  clipped: boolean
}
export type SqlError = {message: string; code?: string; hint?: string; detail?: string; position?: number}
export type Answer = {
  grids: Grid[]; elapsed: number; notices: string[]; error?: SqlError; tables?: Table[]
}
export type Request = {sql: string; sandbox: boolean}
export type Ready = {version: string; locale: string; signatures: Signature[]}
export type WorkerMessage = {ready: Ready} | {fatal: string} | {answer: Answer}
export type DatabaseStatus = {phase: 'loading'|'busy'|'ready'|'failed'; info?: Ready; error?: string; extra?: Table[]}

// One query at a time. A worker can be terminated even if PostgreSQL is
// blocked inside synchronous WebAssembly. No external server is involved.
export class Database {
  private worker?: Worker
  private finish?: (answer: Answer) => void
  private timeout?: number
  private status: DatabaseStatus = {phase: 'loading'}
  private listeners = new Set<() => void>()
  sandbox = false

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
    this.sandbox = sandbox
    this.publish({phase: 'loading'})
    try {
      const worker = new Worker(new URL('./postgres.worker.ts', import.meta.url), {type: 'module'})
      this.worker = worker
      this.timeout = window.setTimeout(() => this.fail('База не загрузилась за минуту. Проверь память и перезапусти среду.'), 60000)
      worker.onerror = e => {
        if (this.worker === worker) this.fail(e.message || 'Не удалось загрузить модуль PostgreSQL.')
      }
      worker.onmessage = ({data}: MessageEvent<WorkerMessage>) => {
        if (this.worker !== worker) return
        window.clearTimeout(this.timeout)
        if ('fatal' in data) return this.fail(data.fatal)
        if ('ready' in data) return this.publish({phase: 'ready', info: data.ready})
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
    if (!worker || this.status.phase !== 'ready') throw new Error('Дождись готовности учебной базы.')
    this.publish({...this.status, phase: 'busy'})
    return new Promise(resolve => {
      this.finish = resolve
      const seconds = this.sandbox ? 60 : 15
      this.timeout = window.setTimeout(() => {
        this.start(this.sandbox, `Превышено ${seconds} с. Вычисления остановлены, временная база пересоздана.`)
      }, seconds * 1000)
      worker.postMessage({sql, sandbox: this.sandbox} satisfies Request)
    })
  }
}

export function warmupCheck(result: Answer) {
  const expected = [
    ['8', 'Old Dock Station', '60.00', '2.90'],
    ['5', 'Nebula Keyboard', '79.90', '4.40'],
    ['15', 'DockMini USB-C Hub', '79.90', '4.40'],
    ['18', 'Capsule SSD', '129.90', '4.90'],
    ['11', 'ViewMax 24', '199.00', '4.20'],
  ]
  const grid = result.grids[0]
  if (result.error) return result.error.message
  if (!grid || grid.columns.map(c => c.name).join(',') !== 'product_id,product_name,price,rating') {
    return 'Сверь количество, названия и порядок столбцов с исходной выборкой.'
  }
  if (grid.count !== expected.length) return `В результате ${grid.count} строк. Требуется ровно пять.`
  if (grid.rows.some(row => row[2] === null || Number(row[2]) < 60)) return 'В выдаче осталась цена ниже порога. Проверь, с какой стороны границы находятся подходящие цены.'
  if (!grid.rows.some(row => Number(row[2]) === 60)) return 'Строка на самой границе пропала. Включает ли условие значение 60?'
  if (!expected.every((row, r) => row.every((s, c) => {
    const cell = grid.rows[r]?.[c]
    return cell != null && (c === 1 ? s === cell : Number(cell) === Number(s))
  }))) return 'Проверь состав и порядок строк. Какие значения определяют порядок при равной цене?'
  return ''
}
