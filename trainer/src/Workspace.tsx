import {useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties} from 'react'
import {AlignLeft, ChevronRight, CircleCheck, CircleCheckBig, CloudOff, Database as DatabaseIcon, FileCode2, History, Keyboard, List, LoaderCircle, Maximize2, Minimize2, Play, RotateCcw, Save, Square, Table2} from 'lucide-react'
import {example, rowText, type Exercise, type Table} from './course'
import {Editor, type EditorHandle, type Fragment} from './Editor'
import {ExercisePanel, type Left} from './Exercises'
import {warmupCheck} from './postgres'
import {discrepancy} from './offline'
import {initial, useProgress} from './profile'
import {HistoryPane, ReviewPane} from './Review'
import {problemFor, Results, ResultTools, type Run} from './Results'
import {CopyButton, Dialog, IconButton, cx, useApp} from './ui'

type Bottom = 'result' | 'check' | 'history'
export type WorkView = {left: Left; target: string; bottom: Bottom; attemptAt?: number}
export const defaultView: WorkView = {left: 'task', target: '', bottom: 'result'}

export function DatabaseButton() {
  const {db, panel} = useApp()
  const status = useSyncExternalStore(db.subscribe, db.state)
  const ready = status.phase === 'ready'
  const failed = status.phase === 'failed'
  return <button className="connection" onClick={() => panel('database')}
    title={failed ? status.error : `${status.info?.version ?? 'PostgreSQL'} · ${db.sandbox ? 'Песочница' : 'Только чтение'}`}>
    <span className={cx('dot', ready ? db.sandbox ? 'waiting' : 'ok' : failed ? 'bad' : 'loading')}/>
    <span>{failed ? 'Нет подключения' : db.sandbox ? 'Песочница' : 'PostgreSQL 18'}</span>
    <DatabaseIcon size={16}/>
  </button>
}

function Divider({value, change, vertical = false}: {value: number; change: (n: number) => void; vertical?: boolean}) {
  const min = vertical ? 26 : 30
  const max = vertical ? 56 : 76
  const move = (n: number) => change(Math.min(max, Math.max(min, n)))
  return <div className="divider" role="separator" tabIndex={0} aria-label={vertical ? 'Ширина задания' : 'Высота редактора'}
    aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max}
    onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
    onPointerMove={e => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
      const rect = e.currentTarget.parentElement!.getBoundingClientRect()
      move(100 * (vertical ? (e.clientX - rect.left) / rect.width : (e.clientY - rect.top) / rect.height))
    }}
    onDoubleClick={() => change(vertical ? 35 : 53)}
    onKeyDown={e => {
      if (e.key === (vertical ? 'ArrowRight' : 'ArrowDown')) move(value + 3)
      else if (e.key === (vertical ? 'ArrowLeft' : 'ArrowUp')) move(value - 3)
      else return
      e.preventDefault()
    }}><i/></div>
}

function RunButton({run, disabled}: {run: () => void; disabled: boolean}) {
  const {db, confirm} = useApp()
  const {phase} = useSyncExternalStore(db.subscribe, db.state)
  if (phase === 'busy') return <button className="btn stop" onClick={async () => {
    if (!db.sandbox || await confirm({title: 'Остановить запрос?', text: 'Временная песочница будет создана заново. SQL в редакторе сохранится.', accept: 'Остановить', danger: true})) {
      if (db.state().phase === 'busy') db.start()
    }
  }}><Square size={14} fill="currentColor"/>Остановить</button>
  return <button className="btn execute" onClick={run} disabled={disabled || phase !== 'ready'} title="Выполнить запрос или выделение (Ctrl + Enter)">
    {phase === 'loading' ? <LoaderCircle size={17} className="spin"/> : <Play size={15} fill="currentColor"/>}
    Выполнить<kbd>Ctrl ↵</kbd>
  </button>
}

function useDatabase() {
  const {db, course} = useApp()
  const status = useSyncExternalStore(db.subscribe, db.state)
  const tables = useMemo(() => !status.extra?.length ? course.data.tables : [...course.data.tables, ...status.extra], [course, status.extra])
  return {status, tables}
}

const outputTabs = [['result', Table2, 'Результат'], ['check', CircleCheckBig, 'Проверка'], ['history', History, 'История']] as const
export function Workspace({item, view, change, visible}: {
  item: Exercise; view: WorkView; change: (patch: Partial<WorkView>) => void; visible: boolean
}) {
  const {course, store, db, read, panel, notify, confirm, navigate, lookup} = useApp()
  const {dirty, error, profile} = useProgress(store)
  const {status, tables} = useDatabase()
  const [wide, focus] = useState(false)
  const [left, width] = useState(35)
  const [height, resize] = useState(53)
  const editor = useRef<EditorHandle>(null)
  const results = useRef<HTMLDivElement>(null)
  // Deleting a personal lesson frees its number. A result can be shared only
  // with the exact task that produced it, even if another task reuses the ID.
  const [previous, setRun] = useState<Run & {task: Exercise['task']}>()
  const [index, setIndex] = useState(0)
  const id = item.task.id
  const warm = id === 'warmup'
  const w = store.get(id)
  const code = w.code
  const run = previous?.task === item.task && previous.sandbox === db.sandbox ? previous : undefined
  const stale = !!run && run.code !== code
  const problem = useMemo(() => stale ? undefined : problemFor(run), [stale, run])
  const grid = run?.answer.grids[index]
  const auto = useRef(!profile.tasks.warmup && warm)
  const active = useRef(true)
  useEffect(() => () => {active.current = false}, [])
  useEffect(() => {
    if (!visible) focus(false)
    if (!wide || !visible) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) focus(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [wide, visible])
  useEffect(() => {
    if (!auto.current || status.phase !== 'ready') return
    auto.current = false
    if (warm && !db.sandbox && code === example) {
      // This is a fixed, reviewed SELECT from the course. Never auto-run drafts.
      void db.run(example).then(answer => {
        if (active.current && store.value.current === 'warmup') {
          setRun({id, task: item.task, code: example, sql: example, partial: false, offset: 0, answer, sandbox: false})
        }
      })
    }
  }, [status.phase, code, warm, db, store, id, item.task])
  useEffect(() => {if (status.phase === 'loading') setRun(undefined)}, [status.phase])

  const show = (bottom: Bottom) => {
    change({bottom, attemptAt: undefined})
    if (matchMedia('(max-width: 800px)').matches) requestAnimationFrame(() => results.current?.scrollIntoView({block: 'nearest'}))
  }
  function save() {
    const code = store.get(id).code
    if (!code.trim()) return notify('Редактор пуст.')
    store.record(id, {kind: 'save', code})
    void store.flush().then(() => notify(store.state().error || 'Версия сохранена в истории'))
  }
  async function replace(next: string, reset: boolean) {
    if (next === code) return
    if (code && !await confirm({title: reset ? 'Сбросить запрос?' : 'Восстановить версию?',
      text: 'Текущий текст останется в истории задания. Отметка о выполнении будет снята.', accept: reset ? 'Сбросить' : 'Восстановить', danger: reset})) return
    store.record(id, {code, kind: reset ? 'reset' : 'restore'}, {code: next, done: false})
    setRun(undefined)
    change({bottom: 'result', attemptAt: undefined})
  }
  async function execute(check = false) {
    const rule = item.task.check
    if (check && !warm && !rule) return show('check')
    if (check && db.sandbox) {
      panel('database')
      return notify('Для локальной сверки переключись в режим чтения.')
    }
    if (db.state().phase !== 'ready') return notify('Дождись готовности PostgreSQL.')
    const original = store.get(id).code
    const fragment: Fragment = check ? {sql: original, offset: 0, partial: false} : editor.current!.selection()
    if (!fragment.sql.trim()) return notify('Сначала введи запрос.')
    show('result')
    const sandbox = db.sandbox
    const answer = await db.run(fragment.sql)
    if (!active.current) return
    const current = store.value.current === id
    const same = store.get(id).code === original
    if (current) {
      setIndex(Math.max(0, answer.grids.length - 1))
      setRun({id, task: item.task, code: original, ...fragment, answer, sandbox})
    }
    const base = answer.grids.at(-1)
    if (answer.error) {
      store.record(id, {kind: 'error', code: original, summary: answer.error.message.slice(0, 450)})
    } else if (check) {
      let issue: string
      try {
        issue = rule ? await discrepancy(rule, base) : warmupCheck(answer)
      } catch {
        return notify('В этом браузере недоступна локальная сверка. Запрос выполнен.')
      }
      if (!active.current) return
      store.record(id, {kind: issue ? 'mismatch' : 'match', code: original,
        summary: issue || (warm || rule?.keys ? 'Столбцы, значения и порядок строк соответствуют условию.' :
          'Столбцы и состав строк совпали. Порядок не сравнивался.')}, warm && same ? {done: !issue} : {})
      if (store.value.current === id && store.get(id).code === original) change({bottom: 'check'})
    } else {
      const summary = `${fragment.partial ? 'Выделение · ' : ''}${rowText(base?.count ?? 0)} · ${answer.elapsed} мс`
      store.record(id, {kind: 'run', code: original, summary})
    }
  }

  return <main className={cx('work-page', wide && 'focused')} hidden={!visible}>
    <div className="crumbs">
      <button className="task-menu" onClick={() => panel('tasks')}><List size={18}/>Все задания</button>
      <span className="splitter"/>
      <button className="module-link" onClick={() => navigate('course', item.module.id)}>{item.module.id} · {item.module.title}</button>
      <ChevronRight size={15}/>
      <button className="lesson-link" onClick={() => read(item.lesson.path)}>{item.lesson.id} · {item.lesson.title}</button>
      <DatabaseButton/>
      {Number(item.module.id) >= 8 && <button className="bare lab-shortcut" onClick={() => panel('lab')} title="Лаборатория Docker"><DatabaseIcon size={15}/>Docker</button>}
    </div>
    <div className="workspace" style={{'--left': `${left}%`, '--top': `${height}%`} as CSSProperties}>
      <ExercisePanel key={id} item={item} tab={view.left} setTab={left => change({left, target: ''})} target={view.target}
        tables={tables} insert={s => editor.current?.insert(s)}/>
      <Divider value={left} change={width} vertical/>
      <div className="workbench">
        <section className="code-area">
          <div className="file-bar">
            <FileCode2 size={17}/><span className="filename">{warm ? 'запрос.sql' : `${id}.sql`}</span>
            <button className="format push" aria-label="Форматировать" title="Форматировать запрос или выделение (Shift + Alt + F)" disabled={!code.trim()}
              onClick={() => editor.current?.format()}><AlignLeft size={17}/><span>Форматировать</span></button>
            <i className="splitter"/>
            <IconButton icon={RotateCcw} label="Сбросить запрос" size={17} disabled={code === initial(id)}
              onClick={() => replace(initial(id), true)}/>
            <IconButton icon={wide ? Minimize2 : Maximize2} label={wide ? 'Выйти из режима фокуса' : 'Режим фокуса'} size={17} onClick={() => focus(!wide)}/>
          </div>
          <Editor key={id} ref={editor} value={code} settings={profile.settings} tables={tables} related={course.tables(item.task)}
            signatures={status.info?.signatures} onHelp={lookup}
            onChange={s => store.edit(id, s)} problem={problem} onNotice={notify} onRun={execute} onSave={save}/>
          <div className="run-bar">
            <RunButton run={() => execute()} disabled={!code.trim()}/>
            <button className="btn check" disabled={warm && (!code.trim() || status.phase !== 'ready')} onClick={() => warm ? execute(true) : show('check')}>
              <CircleCheck size={17}/>Проверить
            </button>
            <button className={cx('saved push', error && 'failed')} onClick={save} aria-label="Сохранить в историю" title={error || 'Сохранить версию в истории (Ctrl + S)'}>
              {error ? <CloudOff size={15}/> : dirty ? <LoaderCircle size={14} className="spin"/> : <Save size={14}/>}
              <span>{error ? 'Ошибка' : dirty ? 'Сохранение' : 'Сохранено'}</span>
            </button>
            <IconButton icon={Keyboard} label="Горячие клавиши" onClick={() => panel('shortcuts')} size={19}/>
          </div>
        </section>
        <Divider value={height} change={resize}/>
        <section className="output panel" ref={results}>
          <div className="tabs result-tabs">
            {outputTabs.map(([tab, Icon, title]) =>
              <button key={tab} aria-pressed={view.bottom === tab} onClick={() => show(tab)}>
                <Icon size={16}/>{title}
                {tab === 'result' && grid && <b>{grid.count}</b>}
                {tab === 'history' && w.history.length > 0 && <i className="dot"/>}
              </button>)}
            {view.bottom === 'result' && <ResultTools grid={grid}/>}
          </div>
          {view.bottom === 'result' ? <Results key={id} status={status} run={run} index={index} setIndex={setIndex} stale={stale}
            locate={offset => editor.current?.locate(offset)}/> :
            <div className="scroll feedback" key={id + view.bottom + (view.attemptAt ?? '')}>
              {view.bottom === 'check' ? <ReviewPane item={item} run={run} attemptAt={view.attemptAt}
                resetAttempt={() => change({attemptAt: undefined})} check={() => execute(true)}/> :
                <HistoryPane id={id} save={save} restore={s => replace(s, false)}/>}
            </div>}
        </section>
      </div>
    </div>
  </main>
}

const none: Table[] = []
export function Experiment({initialCode, close}: {initialCode: string; close: () => void}) {
  const {db, store, notify, confirm} = useApp()
  const {status, tables} = useDatabase()
  const [code, edit] = useState(initialCode)
  const [run, setRun] = useState<Run>()
  const [index, setIndex] = useState(0)
  const editor = useRef<EditorHandle>(null)
  const problem = useMemo(() => run?.code === code ? problemFor(run) : undefined, [code, run])
  async function execute() {
    if (status.phase !== 'ready') return
    const f = editor.current!.selection()
    if (!f.sql.trim()) return
    const answer = await db.run(f.sql)
    setRun({id: '', code, ...f, answer, sandbox: db.sandbox})
    setIndex(Math.max(0, answer.grids.length - 1))
  }
  return <Dialog title="Пример из лекции" className="experiment" onClose={async () => {
    if (code === initialCode || await confirm({title: 'Закрыть пример?', text: 'Изменения в этом черновике не сохранятся. Решение задания останется на месте.', accept: 'Закрыть пример'})) close()
  }}>
    <div className="code-area">
      <Editor ref={editor} value={code} settings={store.value.settings} tables={tables} related={none} problem={problem}
        signatures={status.info?.signatures}
        onChange={edit} onNotice={notify} onRun={execute} onSave={() => notify('Это временный редактор. Скопируй текст перед закрытием.')}/>
      <div className="run-bar">
        <RunButton run={execute} disabled={!code.trim()}/>
        <CopyButton text={code} label="Копировать запрос"/>
        <span className="push">{db.sandbox ? 'Общая песочница' : 'Только чтение'}</span>
      </div>
    </div>
    <div className="output">
      <Results status={status} run={run} index={index} setIndex={setIndex} stale={!!run && run.code !== code}
        locate={offset => editor.current?.locate(offset)}/>
    </div>
  </Dialog>
}
