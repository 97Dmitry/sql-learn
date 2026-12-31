import type {Answer} from '../../../shared/sql'
import type {Request, WorkerMessage} from './protocol'

// A new PostgreSQL instance per command. Nothing from this instance is
// reused by the editor or another test, even if a statement changes a GUC.
export function runIsolated(input: number, sql: string, signal: AbortSignal, events = false): Promise<Answer> {
  return new Promise((resolve, reject) => {
    if (![0,1,2].includes(input)) return reject(new Error('Тренажёр не распознал набор данных. Закрой окно проверки и выбери набор заново.'))
    if (signal.aborted) return reject(signal.reason)
    const worker = new Worker(new URL('./postgres.worker.ts', import.meta.url), {type:'module', name:'trial'})
    worker.postMessage({input,events})
    let timer = window.setTimeout(() => fail('Не удалось подготовить базу за минуту. Повтори проверку.'), 60000)
    function dispose() {
      clearTimeout(timer)
      worker.terminate()
      signal.removeEventListener('abort', abort)
    }
    function abort() {dispose(); reject(signal.reason)}
    function fail(text: string) {dispose(); reject(new Error(text))}
    signal.addEventListener('abort', abort, {once:true})
    worker.onerror = e => fail(e.message || 'Не удалось запустить PostgreSQL. Повтори проверку.')
    worker.onmessage = ({data}: MessageEvent<WorkerMessage>) => {
      if ('fatal' in data) return fail(data.fatal)
      if ('answer' in data) {dispose(); resolve(data.answer); return}
      clearTimeout(timer)
      timer = window.setTimeout(() => fail('Тренажёр остановил запрос через 15 секунд. Проверь условия отбора и соединения таблиц.'), 15000)
      worker.postMessage({sql, sandbox:false} satisfies Request)
    }
  })
}
