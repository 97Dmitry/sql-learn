import {useEffect, useRef, useState} from 'react'
import {useStore} from '../../../entities/profile'
import {api, message} from '../../../shared/api'
import {useNavigation} from '../../../shared/navigation'
import type {Answer, Fragment, Run} from '../../../shared/sql'
import {useFeedback} from '../../../shared/ui'

type Status = {
  state: 'running'|'stopped'|'empty'|'lost'|'unavailable'
  name?: string; volume?: string; generation: string; pending?: string; message?: string
}
type Action = 'status'|'start'|'stop'|'reset'|'cleanup'
export const labels = {A:'Сеанс A', B:'Сеанс B', observer:'Наблюдатель', admin:'Администратор'}
type Slot = keyof typeof labels
export const slots = Object.keys(labels) as Slot[]
type Response = Answer & {session: string; pid: number; transaction: 'I'|'T'|'E'}
type Tab = {
  code: string; saved: string; index: number; run?: Run; session?: string; pid?: number; transaction?: Response['transaction']
  pending?: AbortController; error?: string
}
const blank = (): Tab => ({code:'', saved:'', index:0})
const emptyTabs = () => ({A:blank(), B:blank(), observer:blank(), admin:blank()})
const detached = {session:undefined, pid:undefined, transaction:undefined, pending:undefined}

async function disconnect(sessions: string[]) {
  if (sessions.length) await api('lab/disconnect', {sessions})
}

// One connection per tab. A response always belongs to the slot that issued
// the request, even after the user has moved on to another session.
export function useLab(id: string, selection: () => Fragment) {
  const store = useStore()
  const {panel} = useNavigation()
  const {notify, confirm} = useFeedback()
  const [state, set] = useState<Status>()
  const [operation, setOperation] = useState<Action>()
  const [error, setError] = useState('')
  const [slot, choose] = useState<Slot>('A')
  const [tabs, update] = useState(emptyTabs)
  const latest = useRef(tabs)
  const busy = useRef(false)
  const active = tabs[slot]
  const running = state?.state === 'running'
  const waiting = slots.some(k => tabs[k].pending)
  const admin = slot === 'admin'

  function patch(key: Slot, change: Partial<Tab>) {
    const value = latest.current
    latest.current = {...value, [key]: {...value[key], ...change}}
    update(latest.current)
  }
  function clearSessions() {
    for (const key of slots) patch(key, {...detached, run:undefined, error:undefined, index:0})
  }
  function tickets() {return slots.flatMap(k => latest.current[k].session || [])}
  useEffect(() => {
    void manage('status')
    const leave = () => {void disconnect(tickets()).catch(() => {})}
    const protect = (event: BeforeUnloadEvent) => {
      if (slots.some(k => {
        const t = latest.current[k]
        return t.pending || t.code !== t.saved || (t.transaction && t.transaction !== 'I')
      })) event.preventDefault()
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('beforeunload', protect)
    return () => {
      window.removeEventListener('pagehide', leave)
      window.removeEventListener('beforeunload', protect)
      leave()
    }
  }, [])

  async function manage(action: Action) {
    if (busy.current || waiting) return
    let proof = ''
    if (action === 'stop') {
      if (!await confirm({title:'Остановить PostgreSQL?', text:'Завершатся все подключения к этой лаборатории, включая psql. Незавершённые транзакции откатятся. Зафиксированные изменения и текст в редакторах сохранятся.', accept:'Остановить сервер'})) return
      proof = state?.name || ''
    }
    if (action === 'reset') {
      if (!await confirm({title:'Вернуть базу в исходное состояние?', text:`SQL Learn подготовит и проверит новый PostgreSQL 18. Затем закроет все сеансы и удалит том ${state?.volume} вместе со всеми данными, ролями и таблицами. Отменить это действие нельзя. Ответы и прогресс сохранятся.`, accept:'Удалить данные и пересоздать', danger:true})) return
      proof = state?.volume || ''
    }
    if (action === 'cleanup') {
      if (!await confirm({title:'Удалить неиспользуемый том?', text:`После прерванной операции осталась отдельная копия sql-learn-${state?.pending}-data. Все её данные будут удалены. Текущая база сохранится.`, accept:'Удалить копию', danger:true})) return
      proof = state?.pending || ''
    }
    busy.current = true
    setOperation(action)
    setError('')
    try {
      const next = action === 'status' ? await api<Status>('lab') :
        await api<Status>(`lab/${action}`, {generation:state?.generation || '', confirm:proof})
      if (next.state !== 'running' || state?.generation !== next.generation) {
        await disconnect(tickets()).catch(() => {})
        clearSessions()
      }
      set(next)
      if (action === 'reset') {choose('A'); notify('Исходная база проверена и готова к работе.')}
    } catch (e) {
      setError(message(e))
      // Do not infer the outcome of an interrupted resource change.
      if (action !== 'status') {
        const next = await api<Status>('lab').catch(() => undefined)
        if (next?.generation !== state?.generation || next?.state !== 'running') clearSessions()
        set(next)
      }
    } finally {
      setOperation(undefined)
      busy.current = false
    }
  }

  function source(pid?: number) {
    return `Docker · ${labels[slot]} · ${admin ? 'sql_admin' : 'sql_student'}${pid ? ' · PID ' + pid : ''}`
  }
  // The main editor, comparisons and catalog reads all share this exact slot.
  // Never replay a statement after cancellation or an expired connection.
  async function query(sql: string) {
    if (!state || !running || busy.current || latest.current[slot].pending) return
    if (admin && !await confirm({title:'Выполнить с правами sql_admin?', text:'Суперпользователь может менять роли и все данные, читать файлы и запускать программы внутри контейнера. Запускай только собственные проверенные команды. Для обычной практики выбери A или B.', accept:'Выполнить как sql_admin', danger:true})) return
    const current = latest.current[slot]
    if (busy.current || current.pending || current.session !== active.session && active.session) return
    const request = new AbortController()
    patch(slot, {pending:request, error:undefined})
    try {
      const answer = await api<Response>('lab/query', {generation:state.generation, slot, session:current.session || '', sql, admin}, request.signal)
      const {session, pid, transaction, ...result} = answer
      patch(slot, {pending:undefined, transaction, pid, session})
      return {...result, source:source(pid)}
    } catch (e) {
      const error = request.signal.aborted ? 'Соединение прервано. Команда могла успеть выполниться. Сверь данные перед повтором.' : message(e)
      patch(slot, {...detached, run:undefined, error})
      if (current.session) void disconnect([current.session]).catch(() => {})
      throw new Error(error)
    }
  }
  async function execute() {
    const fragment = selection()
    if (!fragment.sql.trim()) return notify('Введи запрос или выдели его часть.')
    const answer = await query(fragment.sql).catch(() => undefined) // query already reports connection errors in the slot
    if (!answer) return
    const run = {id, ...fragment, code:active.code, answer, sandbox:true, source:answer.source}
    patch(slot, {run, index:Math.max(0,answer.grids.length-1)})
  }
  async function cancel() {
    const request = active.pending
    if (!request || !await confirm({title: 'Прервать сеанс?',
      text: 'Подключение закроется, и PostgreSQL откатит незавершённую транзакцию. Команда могла уже выполниться. Перед повторным запуском проверь данные.',
      accept: 'Прервать сеанс', danger: true})) return
    if (latest.current[slot].pending === request) request.abort()
  }
  async function detach() {
    if (!active.session || active.pending) return
    if (active.transaction !== 'I' && !await confirm({title:'Завершить сеанс?', text:'Незавершённая транзакция откатится. Текст редактора сохранится.', accept:'Закрыть сеанс'})) return
    try {
      await disconnect([active.session])
      patch(slot, {...detached, run:undefined, error:undefined})
    } catch (err) {patch(slot,{error:message(err)})}
  }
  async function close() {
    if (waiting || operation) return
    const unsaved = slots.some(k => tabs[k].code && tabs[k].code !== tabs[k].saved)
    const open = slots.some(k => tabs[k].transaction && tabs[k].transaction !== 'I')
    if ((unsaved || open) && !await confirm({title:'Закрыть лабораторию?', text:
      `${unsaved ? 'Несохранённый текст сеансов исчезнет. ' : ''}${open ? 'Незавершённые транзакции откатятся. ' : ''}Контейнер продолжит работу, если он запущен.`, accept:'Закрыть лабораторию'})) return
    panel(null)
  }
  async function fromTask() {
    const code = store.get(id).code
    if (!code) return notify('В редакторе задания пока пусто.')
    if (active.code && active.code !== code && !await confirm({title:'Заменить текст сеанса?', text:'Текущий текст этого сеанса будет заменён черновиком из задания. SQL не запустится.', accept:'Загрузить черновик'})) return
    patch(slot, {code, saved:code})
  }
  async function save() {
    if (!active.code.trim() || admin) return notify('Скопируй нужный текст вручную. Административные команды не сохраняются в ответах автоматически.')
    if (!await confirm({title:'Записать в ответ задания?', text:`Весь текст «${labels[slot]}» станет текущим черновиком ${id === 'warmup' ? 'разминки' : id}. Предыдущий текст останется в истории. Проверь, что здесь нет паролей и других секретов.`, accept:'Сохранить в задание'})) return
    const previous = store.get(id).code
    if (previous !== active.code) {
      if (previous) store.record(id, {kind:'save', code:previous, summary:'Перед переносом из Docker'})
      store.edit(id, active.code)
    }
    await store.flush()
    if (store.state().error) return setError(store.state().error)
    if (latest.current[slot].code === active.code) patch(slot,{saved:active.code})
    notify('Черновик задания сохранён в профиле.')
  }
  return {
    state, operation, error, running, ready: !operation && !waiting, manage, close,
    tabs, slot, active, admin, choose, execute, detach, fromTask, save, query, source:source(active.pid),
    edit: (code: string) => patch(slot, {code}),
    setIndex: (index: number) => patch(slot, {index}),
    cancel,
  }
}
