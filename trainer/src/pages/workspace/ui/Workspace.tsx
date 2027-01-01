import {TransactionJournal} from '../../../features/transactions'
import {useEffect, useMemo, useRef, useState, type CSSProperties} from 'react'
import {AlignLeft, ChevronRight, CircleCheck, CircleCheckBig, CloudOff, Database as DatabaseIcon, History, Keyboard, List, LoaderCircle, Maximize2, Minimize2, Play, RotateCcw, Save, Square, Table2} from 'lucide-react'
import {fingerprint, useCourse, type Exercise} from '../../../entities/course'
import {useDatabase, useDatabaseStatus} from '../../../entities/database'
import {initial, useProgress, useStore} from '../../../entities/profile'
import {QueryEditor, useBrowserSession, type EditorHandle} from '../../../widgets/query-editor'
import {Results, ResultTools} from '../../../features/results'
import {useNavigation} from '../../../shared/navigation'
import {problemFor, type Run} from '../../../shared/sql'
import {CopyButton, Dialog, IconButton, cx, useFeedback} from '../../../shared/ui'
import {useQuery} from '../model/useQuery'
import {ExercisePanel, type Left} from './Exercises'
import {HistoryPane, ReviewPane} from './Review'

type Bottom = 'result' | 'check' | 'history'
export type WorkView = {left: Left; target: string; bottom: Bottom; attemptAt?: number}
export const defaultView: WorkView = {left: 'task', target: '', bottom: 'result'}

function DatabaseButton() {
  const db = useDatabase()
  const {panel} = useNavigation()
  const status = useDatabaseStatus()
  const ready = status.phase === 'ready'
  const failed = status.phase === 'failed'
  const mode = db.sandbox ? 'Временная песочница' : 'Только чтение'
  return <button className="connection" onClick={() => panel('database')}
    title={failed ? status.error : `PGlite в браузере · ${status.info?.version ?? 'PostgreSQL 18'} · ${mode}`}>
    <span className={cx('dot', ready ? db.sandbox ? 'waiting' : 'ok' : failed ? 'bad' : 'loading')}/>
    <span>{failed ? 'Нет связи' : db.sandbox ? 'Песочница' : 'PGlite'}</span>
    <span className="sr-only">{failed ? 'с PGlite' : db.sandbox ? 'PGlite' : mode}. Настройки базы</span>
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
  const session = useBrowserSession()
  const {phase} = useDatabaseStatus()
  if (phase === 'busy') return <button className="btn stop" onClick={session.cancel}><Square size={14} fill="currentColor"/>Остановить</button>
  return <button className="btn execute" onClick={run} disabled={disabled || phase !== 'ready'} title="Выполнить запрос или выделенный фрагмент (Ctrl + Enter)">
    {phase === 'loading' ? <LoaderCircle size={17} className="spin"/> : <Play size={15} fill="currentColor"/>}
    Выполнить<kbd>Ctrl ↵</kbd>
  </button>
}

function useDatabaseView() {
  const db = useDatabase()
  const course = useCourse()
  const status = useDatabaseStatus()
  const tables = useMemo(() => !status.extra?.length ? course.data.tables : [...course.data.tables, ...status.extra], [course, status.extra])
  const session = useBrowserSession()
  return {db, status, tables, session}
}

const outputTabs = [['result', Table2, 'Результат'], ['check', CircleCheckBig, 'Проверка'], ['history', History, 'История']] as const
export function Workspace({item, view, change, visible}: {
  item: Exercise; view: WorkView; change: (patch: Partial<WorkView>) => void; visible: boolean
}) {
  const course = useCourse()
  const store = useStore()
  const {read, panel, navigate, lookup} = useNavigation()
  const {notify, confirm} = useFeedback()
  const {dirty, error, profile} = useProgress()
  const {db, status, tables, session} = useDatabaseView()
  const [wide, focus] = useState(false)
  const [left, width] = useState(35)
  const [height, resize] = useState(53)
  const editor = useRef<EditorHandle>(null)
  const results = useRef<HTMLDivElement>(null)
  const {run, index, setIndex, stale, problem, execute, clear} = useQuery(item.task, status.phase, {
    selection: () => editor.current!.selection(),
    show,
    checked: () => change({bottom: 'check'}),
  })
  const id = item.task.id
  const previous = useRef(id)
  const workspace = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!visible || previous.current === id) return
    if (wide) return focus(false)
    previous.current = id
    workspace.current?.querySelector<HTMLElement>('.instruction h1')?.focus({preventScroll: true})
  }, [id, visible, wide])
  const warm = id === 'warmup'
  const w = store.get(id)
  const code = w.code
  const grid = run?.answer.grids[index]
  useEffect(() => {
    if (!visible) focus(false)
    if (!wide || !visible) return
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) focus(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [wide, visible])
  function show(bottom: Bottom) {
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
      text: 'Текущий текст останется в истории задания. Тренажёр снимет отметку о выполнении.', accept: reset ? 'Сбросить' : 'Восстановить', danger: reset})) return
    store.record(id, {code, kind: reset ? 'reset' : 'restore'}, {code: next, done: false})
    clear()
    change({bottom: 'result', attemptAt: undefined})
  }

  return <main ref={workspace} className={cx('work-page', wide && 'focused')} hidden={!visible}>
    <div className="crumbs">
      <button className="task-menu" onClick={() => panel('tasks')}><List size={18}/>Все задания</button>
      <span className="splitter"/>
      <button className="module-link" onClick={() => navigate('course', item.module.id)}>{item.module.id} · {item.module.title}</button>
      <ChevronRight size={15}/>
      <button className="lesson-link" onClick={() => read(item.lesson.path)}>{item.lesson.id} · {item.lesson.title}</button>
      <DatabaseButton/>
      <button className="bare lab-shortcut" onClick={() => panel('lab')} title="Открыть отдельную лабораторию PostgreSQL 18 в Docker"><DatabaseIcon size={15}/>Docker</button>
    </div>
    <div className="workspace" style={{'--left': `${left}%`, '--top': `${height}%`} as CSSProperties}>
      <ExercisePanel key={id} item={item} tab={view.left} setTab={left => change({left, target: ''})} target={view.target}
        tables={tables} openDiagram={() => editor.current?.diagram()} insert={s => editor.current?.insert(s)}/>
      <Divider value={left} change={width} vertical/>
      <div className="workbench">
        <section className="code-area">
          <QueryEditor onCompare={async () => {
            const answer = await fingerprint(code)
            if (store.value.current === id && store.get(id).code === code) {
              store.study(id,{kind:'comparison',at:Date.now(),answer,detail:'Сравнение двух вариантов запроса'})
            }
          }} key={id} ref={editor} value={code} settings={profile.settings} tables={tables} related={course.tables(item.task)}
            filename={warm ? 'запрос.sql' : `${id}.sql`} run={run} index={index} session={{...session,events:item.task.trials?.parts.some(p => p.events)}}
            signatures={status.info?.signatures} onHelp={lookup}
            onChange={s => store.edit(id, s)} problem={problem} onNotice={notify} onRun={execute} onSave={save}>
            <button className="format" aria-label="Форматировать" title="Форматировать запрос или выделенный фрагмент (Shift + Alt + F)" disabled={!code.trim()}
              onClick={() => editor.current?.format()}><AlignLeft size={17}/><span>Форматировать</span></button>
            <i className="splitter"/>
            <IconButton icon={RotateCcw} label="Сбросить запрос" size={17} disabled={code === initial(id)}
              onClick={() => replace(initial(id), true)}/>
            <IconButton icon={wide ? Minimize2 : Maximize2} label={wide ? 'Выйти из режима фокуса' : 'Режим фокуса'} size={17} onClick={() => focus(!wide)}/>
          </QueryEditor>
          <div className="run-bar">
            <RunButton run={() => execute()} disabled={!code.trim()}/>
            <button className="btn check" disabled={warm && (!code.trim() || status.phase !== 'ready')} onClick={() => warm ? execute(true) : show('check')}>
              <CircleCheck size={17}/>Проверить
            </button>
            <button className={cx('saved push', error && 'failed')} onClick={save} aria-label="Сохранить в историю" title={error || 'Сохранить версию в истории (Ctrl + S)'}>
              {error ? <CloudOff size={15}/> : dirty ? <LoaderCircle size={14} className="spin"/> : <Save size={14}/>}
              <span>{error ? 'Ошибка' : dirty ? 'Сохранение' : 'Сохранено'}</span>
            </button>
            {db.sandbox && <TransactionJournal compact journal={db.journal}/>}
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
            plan={() => editor.current?.plan()} steps={() => editor.current?.steps()} locate={offset => editor.current?.locate(offset)}/> :
            <div className="scroll feedback" key={id + view.bottom + (view.attemptAt ?? '')}>
              {view.bottom === 'check' ? <ReviewPane item={item} run={run} selection={() => editor.current!.selection()} attemptAt={view.attemptAt}
                resetAttempt={() => change({attemptAt: undefined})} check={() => execute(true)}/> :
                <HistoryPane id={id} save={save} restore={s => replace(s, false)}/>}
            </div>}
        </section>
      </div>
    </div>
  </main>
}

export function Experiment({item, initialCode, close}: {item: Exercise; initialCode: string; close: () => void}) {
  const course = useCourse()
  const store = useStore()
  const {notify, confirm} = useFeedback()
  const {db, status, tables, session} = useDatabaseView()
  const [code, edit] = useState(initialCode)
  const [previous, setRun] = useState<Run>()
  const run = previous?.source === session.source ? previous : undefined
  const [index, setIndex] = useState(0)
  const editor = useRef<EditorHandle>(null)
  const problem = useMemo(() => run?.code === code ? problemFor(run) : undefined, [code, run])
  async function execute() {
    if (status.phase !== 'ready') return
    const f = editor.current!.selection()
    if (!f.sql.trim()) return
    const {sandbox, source} = db
    const answer = await db.run(f.sql)
    if (source !== db.source) return notify(answer.error?.message ?? 'Сеанс завершён.')
    setRun({id: '', code, ...f, answer, sandbox, source})
    setIndex(Math.max(0, answer.grids.length - 1))
  }
  return <Dialog title="Пример из лекции" className="experiment" onClose={async () => {
    if (code === initialCode || await confirm({title: 'Закрыть пример?', text: 'Изменения в примере не сохранятся. Текст решения останется в редакторе задания.', accept: 'Закрыть пример'})) close()
  }}>
    <div className="code-area">
      <QueryEditor ref={editor} filename="пример.sql" run={run} index={index} session={session}
        value={code} settings={store.value.settings} tables={tables} related={course.tables(item.task)} problem={problem}
        signatures={status.info?.signatures}
        onChange={edit} onNotice={notify} onRun={execute} onSave={() => notify('Чтобы сохранить пример, скопируй текст перед закрытием окна.')}/>
      <div className="run-bar">
        <RunButton run={execute} disabled={!code.trim()}/>
        {db.sandbox && <TransactionJournal compact journal={db.journal}/>}
        <CopyButton text={code} label="Копировать запрос"/>
        <span className="push">{db.sandbox ? 'Общая песочница' : 'Только чтение'}</span>
      </div>
    </div>
    <div className="output">
      <Results status={status} run={run} index={index} setIndex={setIndex} stale={!!run && run.code !== code}
        plan={() => editor.current?.plan()} steps={() => editor.current?.steps()} locate={offset => editor.current?.locate(offset)}/>
    </div>
  </Dialog>
}
