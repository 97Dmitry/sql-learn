import {useEffect, useMemo, useRef, useState, useSyncExternalStore} from 'react'
import {AlignLeft, ArrowDownToLine, CircleStop, Database, HardDrive, LoaderCircle, Play, RefreshCw, RotateCcw, Save, ShieldAlert, Square, Terminal, Unplug} from 'lucide-react'
import type {Exercise} from './course'
import {Editor, type EditorHandle} from './Editor'
import type {Answer} from './postgres'
import {api, message} from './profile'
import {problemFor, Results, ResultTools, type Run} from './Results'
import {CopyButton, Dialog, IconButton, cx, useApp} from './ui'
import './lab.css'

type Status = {
  state: 'running'|'stopped'|'empty'|'lost'|'unavailable'
  name?: string; volume?: string; generation: string; pending?: string; message?: string
}
type Action = 'status'|'start'|'stop'|'reset'|'cleanup'
const actions = {status:'Проверка Docker', start:'Запуск PostgreSQL', stop:'Остановка', reset:'Подготовка новой базы', cleanup:'Очистка тома'}
const titles = {running:'Сервер запущен', stopped:'Сервер остановлен', empty:'Первый запуск', unavailable:'Docker недоступен', lost:'Том не найден'}
const labels = {A:'Сеанс A', B:'Сеанс B', observer:'Наблюдатель', admin:'Администратор'}
type Slot = keyof typeof labels
const slots = Object.keys(labels) as Slot[]
const tx = {I:'Вне транзакции', T:'В транзакции', E:'Транзакция прервана'}
type Response = Answer & {session: string; pid: number; transaction: keyof typeof tx}
type Tab = {
  code: string; saved: string; index: number; run?: Run; session?: string; pid?: number; transaction?: keyof typeof tx
  pending?: AbortController; error?: string
}
const blank = (): Tab => ({code:'', saved:'', index:0})
const emptyTabs = () => ({A:blank(), B:blank(), observer:blank(), admin:blank()})
const detached = {session:undefined, pid:undefined, transaction:undefined, pending:undefined}

async function disconnect(sessions: string[]) {
  if (sessions.length) await api('lab/disconnect', {sessions})
}

export function DockerLab({item}: {item: Exercise}) {
  const {db, panel, store, notify, confirm, course} = useApp()
  const editor = useRef<EditorHandle>(null)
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
  const id = item.task.id
  const status = useSyncExternalStore(db.subscribe, db.state)
  const problem = useMemo(() => active.run?.code === active.code ? problemFor(active.run) : undefined, [active])
  const related = useMemo(() => course.tables(item.task), [course, item.task])
  const role = admin ? 'sql_admin' : 'sql_student'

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

  async function execute() {
    if (!state || !running || busy.current || latest.current[slot].pending) return
    const fragment = editor.current!.selection()
    if (!fragment.sql.trim()) return notify('Введи SQL или выдели фрагмент.')
    if (admin && !await confirm({title:'Выполнить с правами sql_admin?', text:'Суперпользователь может менять роли и все данные, читать файлы и запускать программы внутри контейнера. Запускай только собственные проверенные команды. Для обычной практики выбери A или B.', accept:'Выполнить как sql_admin', danger:true})) return
    const request = new AbortController()
    patch(slot, {pending:request, error:undefined})
    try {
      const answer = await api<Response>('lab/query', {generation:state.generation, slot, session:active.session || '', sql:fragment.sql, admin}, request.signal)
      const run = {id, ...fragment, code:active.code, answer, sandbox:true}
      patch(slot, {run, index:Math.max(0,answer.grids.length-1), pending:undefined,
        transaction:answer.transaction, pid:answer.pid, session:answer.session})
    } catch (e) {
      const error = request.signal.aborted ? 'Соединение прервано. Команда могла успеть выполниться. Сверь данные перед повтором.' : message(e)
      patch(slot, {...detached, run:undefined, error})
      if (active.session) void disconnect([active.session]).catch(() => {})
    }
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
  const ready = !operation && !waiting
  const command = state?.name ? `docker exec -it --user postgres -e PGAPPNAME=course-${slot} -e "PGOPTIONS=-c search_path=pg_catalog,academy -c timezone=UTC -c lock_timeout=8s -c statement_timeout=60s -c idle_in_transaction_session_timeout=180s${slot === 'observer' ? ' -c default_transaction_read_only=on' : ''}" ${state.name} psql -X -P pager=off -U ${role} -d sql_learn` : ''
  return <Dialog title="Лаборатория Docker" className="docker-lab" prefix={<Database size={20}/>} busy={!ready} onClose={close}>
    <div className="lab-body">
      <aside className="lab-control scroll">
        <div className="inline">
          <span className="kicker">PostgreSQL 18</span>
          <IconButton icon={RefreshCw} label="Обновить статус Docker" className="push" disabled={!ready} onClick={() => manage('status')}/>
        </div>
        <h3 className="inline" role="status">{operation ? <><LoaderCircle className="spin" size={15}/>{actions[operation]}…</> :
          <><span className={cx('dot',running ? 'ok' : state?.state === 'unavailable' ? 'bad' : 'waiting')}/>{state ? titles[state.state] : 'Нет связи'}</>}</h3>
        {operation && ['start','reset'].includes(operation) && <p>При первом запуске Docker скачает образ и подготовит 17 таблиц. Это может занять несколько минут.</p>}
        {state?.message && <p className="danger-text">{state.message}</p>}
        {error && <p className="danger-text" role="alert">{error}</p>}
        {state?.state === 'lost' && <p>Docker не находит прежний том. Для создания чистой базы подтверди сброс.</p>}
        {state?.pending && <div className="lab-warning">
          <p>Осталась копия после незавершённой операции. Перед созданием новой базы её нужно удалить.</p>
          <button className="link danger-text" onClick={() => manage('cleanup')} disabled={!ready}>Удалить лишний том</button>
        </div>}
        <div className="lab-actions">
          {running ? <button className="btn outline" disabled={!ready} onClick={() => manage('stop')}><CircleStop size={16}/>Остановить сервер</button> :
            <button className="btn primary" disabled={!ready || !state || state.state === 'lost' || state.state === 'unavailable' || (!!state.pending && !state.generation)} onClick={() => manage('start')}><Play size={16}/>Запустить в Docker</button>}
          {state?.generation && <button className="bare danger-text" disabled={!ready || !!state.pending} onClick={() => manage('reset')}><RotateCcw size={15}/>Вернуть исходную базу</button>}
        </div>
        <section>
          <h4 className="inline"><HardDrive size={16}/>Постоянный том</h4>
          <p>Зафиксированные изменения переживут остановку и перезапуск. Закрытие окна завершит сеансы, сервер останется запущенным.</p>
          {state?.volume && <details><summary>Имя тома</summary><code>{state.volume}</code></details>}
        </section>
        <section>
          <h4>Как работать</h4>
          <p>Сеансы A и B работают независимо под <code>sql_student</code>. Читай <code>academy</code>, создавай свои объекты в <code>sandbox</code>. Если запрос ждёт блокировку, переключись на соседнюю вкладку.</p>
          <p>Команда — до 60 с, ожидание блокировки — 8 с. Простой в транзакции — 3 минуты, вне её — 15 минут.</p>
          {running && command && !admin && <details>
            <summary>Подключить psql</summary>
            <p>Отдельное соединение. Скопируй команду в терминал с Docker.</p>
            <code>{command}</code><CopyButton text={command} label="Скопировать команду psql"/>
          </details>}
        </section>
        <p>Текст сеансов временный. Перенеси решение в задание кнопкой сохранения или через Ctrl + S.</p>
      </aside>
      <div className="lab-console">
        <nav className="tabs lab-tabs" aria-label="Сеансы PostgreSQL">
          {slots.map(k => <button key={k} aria-pressed={slot === k} className={cx(slot === k && 'active', k === 'admin' && 'danger-text')} onClick={() => choose(k)}>
            {tabs[k].pending ? <LoaderCircle size={15} className="spin"/> : k === 'admin' ? <ShieldAlert size={16}/> :
              <span className={cx('dot', tabs[k].session ? tabs[k].transaction === 'I' ? 'ok' : 'waiting' : 'idle')}/>}
            {labels[k]}</button>)}
        </nav>
        <div className="inline lab-session">
          <b>{role}</b>
          {active.pid && <span>PID {active.pid}</span>}
          {active.transaction && <strong className={cx(active.transaction === 'E' && 'danger-text', active.transaction === 'T' && 'warn-text')}>{tx[active.transaction]}</strong>}
          {active.session && <IconButton icon={Unplug} className="push" label="Завершить сеанс" disabled={!!active.pending} onClick={detach}/>}
        </div>
        {admin && <p className="lab-warning"><ShieldAlert size={17}/>Полные права внутри контейнера. Проверь каждую команду. Не вводи секреты.</p>}
        {slot === 'observer' && <p className="lab-hint">Наблюдение: транзакции по умолчанию открываются только для чтения.</p>}
        <div className="code-area">
          <div className="file-bar">
            <Terminal size={17}/><span className="filename">{slot}.sql</span>
            <IconButton className="push" icon={AlignLeft} label="Форматировать SQL сеанса" onClick={() => editor.current?.format()}/>
            <CopyButton text={active.code} label="Скопировать SQL сеанса"/>
            {!admin && <>
              <IconButton icon={ArrowDownToLine} label="Загрузить текст из задания" onClick={fromTask}/>
              <IconButton icon={Save} label="Сохранить в задание" onClick={save} disabled={!active.code.trim()}/>
            </>}
          </div>
          <Editor key={slot} ref={editor} value={active.code} settings={store.value.settings} tables={course.data.tables} related={related}
            signatures={status.info?.signatures} problem={problem} onChange={code => patch(slot,{code})}
            onNotice={notify} onRun={execute} onSave={save}/>
          <div className="run-bar">
            {active.pending ? <button className="btn stop" onClick={() => active.pending?.abort()}><Square size={14}/>Прервать сеанс</button> :
              <button className={cx('btn',admin ? 'danger' : 'execute')} disabled={!running || !!operation || !active.code.trim()} onClick={execute}>
                <Play size={15}/>{admin ? 'Проверить и выполнить' : 'Выполнить'}<kbd>Ctrl Enter</kbd></button>}
            <span className="push">{running ? 'Docker · sql_learn' : 'Нет подключения'}</span>
          </div>
        </div>
        <div className="output">
          {active.run?.answer.grids[active.index] && <div className="lab-result inline">
            <span>{active.run.answer.grids[active.index].command}</span>
            <ResultTools grid={active.run.answer.grids[active.index]}/>
          </div>}
          {active.error ? <div role="alert" className="sql-error scroll">{active.error}</div> :
            <Results key={slot} status={{phase:active.pending ? 'busy' : 'ready'}} run={active.run} index={active.index}
              setIndex={index => patch(slot,{index})} stale={!!active.run && active.run.code !== active.code} locate={pos => editor.current?.locate(pos)}/>}
        </div>
      </div>
    </div>
  </Dialog>
}
