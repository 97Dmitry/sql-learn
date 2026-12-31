import {useEffect, useMemo, useRef, useState} from 'react'
import {discrepancy, example, warmupCheck, type Exercise} from '../../../entities/course'
import {useDatabase, type DatabaseStatus} from '../../../entities/database'
import {useStore} from '../../../entities/profile'
import {rowText} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import {problemFor, type Fragment, type Run} from '../../../shared/sql'
import {useFeedback} from '../../../shared/ui'

type Task = Exercise['task']
export type WorkspaceRun = Run & {task: Task; comparison?: {ok: boolean; summary: string}}
type QueryView = {
  selection: () => Fragment
  show: (output: 'result' | 'check') => void
  checked: () => void
}

export function useQuery(task: Task, phase: DatabaseStatus['phase'], view: QueryView) {
  const db = useDatabase()
  const store = useStore()
  const {notify} = useFeedback()
  const {panel} = useNavigation()
  const {id, check: rule} = task
  const warm = id === 'warmup'
  const code = store.get(id).code
  // Personal lessons can reuse an ID. Only the original task and database
  // session may expose a previous result (including the optional review sample).
  const [previous, setRun] = useState<WorkspaceRun>()
  const [index, setIndex] = useState(0)
  const run = previous?.task === task && previous.source === db.source ? previous : undefined
  const stale = !!run && run.code !== code
  const problem = useMemo(() => stale ? undefined : problemFor(run), [stale, run])
  const auto = useRef(!store.value.tasks.warmup && warm)
  const active = useRef(true)
  useEffect(() => {
    active.current = true
    return () => {active.current = false}
  }, [])
  useEffect(() => {
    if (!auto.current || phase !== 'ready') return
    auto.current = false
    if (warm && !db.sandbox && code === example) {
      // This is a fixed, reviewed SELECT from the course. Never auto-run drafts.
      const source = db.source
      void db.run(example).then(answer => {
        if (active.current && store.value.current === 'warmup' && source === db.source) {
          setRun({id, task, code: example, sql: example, partial: false, offset: 0, answer, sandbox: false, source})
        }
      })
    }
  }, [phase, code, warm, db, store, id, task])
  useEffect(() => {if (phase === 'loading') setRun(undefined)}, [phase])

  async function execute(check = false) {
    if (check && !warm && !rule) return view.show('check')
    if (check && db.sandbox) {
      panel('database')
      return notify('Для локальной сверки переключись в режим чтения.')
    }
    if (db.state().phase !== 'ready') return notify('Дождись, пока PostgreSQL будет готов к работе.')
    const original = store.get(id).code
    const fragment = check ? {sql: original, offset: 0, partial: false} : view.selection()
    if (!fragment.sql.trim()) return notify('Сначала введи запрос.')
    view.show('result')
    const {sandbox, source} = db
    const answer = await db.run(fragment.sql)
    if (!active.current) return
    if (source !== db.source) return notify(answer.error?.message ?? 'Сеанс завершён.')
    if (store.value.current === id) {
      setIndex(Math.max(0, answer.grids.length - 1))
      setRun({id, task, code: original, ...fragment, answer, sandbox, source})
    }
    const base = answer.grids.at(-1)
    if (answer.error) {
      store.record(id, {kind: 'error', code: original, summary: answer.error.message.slice(0, 450)})
    } else if (check) {
      let issue: string
      try {
        issue = rule ? await discrepancy(rule, base) : await warmupCheck(answer, task.trials)
      } catch {
        return notify('В этом браузере недоступна локальная сверка. Запрос выполнен.')
      }
      if (!active.current) return
      const same = store.get(id).code === original
      const summary = issue || (warm || rule?.keys ? 'Столбцы, значения и порядок строк соответствуют условию.' :
        'Столбцы и строки совпали. В этом задании порядок строк не проверяется.')
      setRun(current => current?.answer === answer ? {...current, comparison: {ok: !issue, summary}} : current)
      store.record(id, {kind: issue ? 'mismatch' : 'match', code: original, summary}, warm && same ? {done: !issue} : {})
      if (store.value.current === id && same) view.checked()
    } else {
      const summary = `${fragment.partial ? 'Выделение · ' : ''}${rowText(base?.count ?? 0)} · ${answer.elapsed} мс`
      store.record(id, {kind: 'run', code: original, summary})
    }
  }

  return {run, index, setIndex, stale, problem, execute, clear: () => setRun(undefined)}
}
