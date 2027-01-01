import {useEffect, useMemo, useRef, useState} from 'react'
import {AlignLeft, Database, Paperclip, Play, Square} from 'lucide-react'
import {inputs, useCourse, type Project, type ProjectStage} from '../../../entities/course'
import {runIsolated, useDatabase, useDatabaseStatus} from '../../../entities/database'
import {projectLimits, useProgress, useStore, type ProjectEvidence} from '../../../entities/profile'
import {Results, ResultTools} from '../../../features/results'
import {TransactionJournal} from '../../../features/transactions'
import {QueryEditor, useBrowserSession, type EditorHandle} from '../../../widgets/query-editor'
import {message} from '../../../shared/api'
import {bytes} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import {problemFor, type Grid, type Run} from '../../../shared/sql'
import {writeProtocol, type Entry} from '../../../shared/transactions'
import {useFeedback} from '../../../shared/ui'
import './project-editor.css'

type Props = {
  project:Project; stage:ProjectStage; code:string
  edit:(code:string)=>void; attach:(e:ProjectEvidence)=>void
}

function planJSON(grid?:Grid) {
  if (!grid || grid.clipped || grid.columns[0]?.name !== 'QUERY PLAN' || grid.command !== 'EXPLAIN') return
  const text = grid.rows.map(row => row[0]).join('\n')
  try {
    const docs = JSON.parse(text)
    if (Array.isArray(docs) && docs.length && docs.every(doc => typeof doc?.Plan?.['Node Type'] === 'string')) return text
  } catch { /* EXPLAIN also supports plain text, XML and YAML. */ }
}

export function ProjectEditor(props:Props) {
  return <StageEditor key={props.project.id + '/' + props.stage.id} {...props}/>
}

function StageEditor({project,stage,code,edit,attach}:Props) {
  const course = useCourse()
  const db = useDatabase()
  const status = useDatabaseStatus()
  const browser = useBrowserSession()
  const {panel,lookup} = useNavigation()
  const {notify} = useFeedback()
  const {profile} = useProgress()
  const store = useStore()
  const editor = useRef<EditorHandle>(null)
  const [variant,chooseVariant] = useState(false)
  const [exercise,chooseExercise] = useState(stage.exercises[0])
  const [partIndex,choosePart] = useState(0)
  const [input,chooseInput] = useState(0)
  const [previous,show] = useState<(Run & {journal?:Entry[]; generated:boolean})>()
  const [index,setIndex] = useState(0)
  const [running,wait] = useState(false)
  const [testing,test] = useState(false)
  const active = useRef<AbortController|null>(null)
  const executing = useRef<{cancel:()=>void;controller:AbortController}|null>(null)
  useEffect(() => () => {
    active.current?.abort()
    executing.current?.controller.abort()
  },[])

  const item = course.byID.get(exercise)
  const parts = item?.task.trials?.parts.filter(p=>p.kind==='rows') ?? []
  const part = parts[partIndex]
  const cases = part?.inputs ?? inputs
  const selected = cases[input]
  const source = variant ? [exercise,part?.label,selected.title].filter(Boolean).join(' · ') : browser.source
  const events = !!part?.events
  const extra = variant ? undefined : status.extra
  const tables = useMemo(() => extra?.length ? [...course.data.tables,...extra] : course.data.tables,[course,extra])
  const related = useMemo(() => {
    if (variant && item) return course.tables(item.task)
    return [...new Set(stage.exercises.flatMap(id => {
      const exercise = course.byID.get(id)
      return exercise ? course.tables(exercise.task) : []
    }))]
  },[course,variant,item,stage])

  // The editor and all of its tools share the same data choice. Each variant
  // command gets a fresh read-only database, including comparisons and plans.
  const session = variant ? {
    source,events,sandbox:false,ready:!testing,server:browser.server,
    cancel:() => active.current?.abort(),
    async query(sql:string) {
      if (active.current) return
      const action = new AbortController()
      active.current = action
      test(true)
      try {
        const answer = await runIsolated(input,sql,action.signal,events)
        if (!action.signal.aborted) return {...answer,source}
      } catch (e) {
        if (!action.signal.aborted) throw e
      } finally {
        if (active.current === action) {active.current=null;test(false)}
      }
    },
  } : browser
  const run = previous?.source === source ? previous : undefined
  const grid = run?.answer.grids[index]
  const plan = useMemo(() => planJSON(grid),[grid])
  const stale = !!run && run.code !== code
  const problem = useMemo(() => !stale && !run?.generated ? problemFor(run) : undefined,[stale,run])

  async function execute(generated = false) {
    const fragment = editor.current?.selection()
    if (!fragment?.sql.trim() || !session.ready || executing.current) return
    const action = new AbortController()
    const pending = {controller:action,cancel:() => action.abort()}
    executing.current = pending
    wait(true)
    show(undefined)
    try {
      let sql = fragment.sql
      if (generated) {
        const {explainSQL} = await import('../../../shared/steps')
        sql = (await explainSQL(sql,false)).command
      }
      if (action.signal.aborted) return
      const last = session.sandbox ? db.journal.entries().at(-1)?.id ?? 0 : 0
      pending.cancel = session.cancel
      const answer = await session.query(sql)
      if (!answer || action.signal.aborted) return
      if (!variant && db.source !== source) return notify(answer.error?.message ?? 'Сеанс завершён.')
      // Exclude other editors, previous connections and automatic catalog reads.
      const journal = session.sandbox ? [
        ...(!stale && run?.journal || []), ...db.journal.entries().filter(e=>e.id>last),
      ].slice(-3000) : undefined
      show({id:stage.id,code,...fragment,sql,generated,answer,sandbox:session.sandbox,source,journal})
      setIndex(Math.max(0,answer.grids.length-1))
    } catch (e) {
      if (!action.signal.aborted) notify(message(e))
    } finally {
      if (executing.current === pending) {executing.current=null;wait(false)}
    }
  }

  function add(kind:'plan'|'journal'|'result') {
    if (!run || stale || running || !variant && db.source !== source) return
    try {
      if (kind === 'journal' && run.journal?.length) {
        attach({kind,text:writeProtocol('sandbox',run.journal)})
      } else if (kind === 'plan' && plan) {
        attach({kind,text:plan})
      } else if (kind === 'result' && grid && !run.answer.error) {
        const text = JSON.stringify({source,elapsed:run.answer.elapsed,partial:run.partial,
          offset:run.offset,length:run.sql.length,grid})
        if (bytes(text)>projectLimits.text) return notify('Результат занимает больше 1 МиБ. Сократи выборку и выполни запрос ещё раз.')
        attach({kind:variant ? 'variant' : 'observation',text})
      }
    } catch (e) {notify(message(e))}
  }

  return <section className="project-editor" aria-label="Запрос этапа">
    <div className="project-connections">
      <label>Данные запроса
        <select value={variant?'variant':'local'} disabled={running || testing}
          onChange={e=>{chooseVariant(e.target.value==='variant');show(undefined)}}>
          <option value="local">{db.sandbox?'Общая песочница':'PGlite · только чтение'}</option>
          <option value="variant">Варианты задания</option>
        </select>
      </label>
      <button className="link" onClick={()=>panel('database')}>Настройки базы</button>
      <button className="link" onClick={()=>panel('lab')}><Database size={16}/>Лаборатория Docker</button>
    </div>
    {variant && <div className="project-cases">
      <fieldset disabled={running || testing}>
        <label>Связанное задание
          <select value={exercise} onChange={e=>{chooseExercise(e.target.value);choosePart(0);chooseInput(0);show(undefined)}}>
            {stage.exercises.map(id=><option key={id} value={id}>{id} · {course.byID.get(id)?.lesson.title}</option>)}
          </select>
        </label>
        {!!parts.length && <label>Часть задания
          <select value={partIndex} onChange={e=>{choosePart(+e.target.value);chooseInput(0);show(undefined)}}>
            {parts.map((p,i)=><option key={i} value={i}>{p.label}</option>)}
          </select>
        </label>}
        <label>Набор данных
          <select value={input} onChange={e=>{chooseInput(+e.target.value);show(undefined)}}>
            {cases.map((c,i)=><option key={i} value={i}>{c.title}</option>)}
          </select>
        </label>
      </fieldset>
      <p>{selected.instruction}</p>
      <p className="sub">{!part && 'В задании нет проверяемой выборки. Здесь доступны общие наборы academy. '}
        Запрос проекта откроет отдельный сеанс для чтения. Ответ и оценка за задание останутся прежними.</p>
    </div>}
    <div className="code-area">
      <QueryEditor ref={editor} label="SQL проекта" filename={project.id+'.sql'} value={code}
        settings={profile.settings} tables={tables} related={related} signatures={status.info?.signatures}
        session={session} run={run} index={index} problem={problem} onHelp={lookup}
        onChange={edit} onNotice={notify} onRun={()=>execute()}
        onSave={()=>void store.flush().then(()=>notify(store.state().error || 'Черновик сохранён.'))}>
        <button className="format" aria-label="Форматировать" title="Форматировать запрос или выделение"
          disabled={!code.trim()} onClick={()=>editor.current?.format()}><AlignLeft size={17}/></button>
      </QueryEditor>
      <div className="run-bar">
        {running ? <button className="btn stop" onClick={()=>executing.current?.cancel()}><Square size={14}/>Остановить</button> :
          <button className="btn execute" disabled={!session.ready || !code.trim()} onClick={()=>execute()}>
            <Play size={15} fill="currentColor"/>Выполнить<kbd>Ctrl ↵</kbd>
          </button>}
        {session.sandbox && <TransactionJournal compact journal={db.journal}/>}
        <span className="push">{variant?'Отдельный сеанс':db.sandbox?'Песочница':'Только чтение'}</span>
      </div>
    </div>
    <div className="output panel">
      <Results status={running ? {phase:'busy'} : variant ? {phase:'ready'} : status} run={run} index={index}
        stale={stale} setIndex={setIndex} plan={()=>editor.current?.plan()} steps={()=>editor.current?.steps()}
        locate={offset=>editor.current?.locate(offset)}/>
    </div>
    <div className="project-attachments">
      <button className="btn soft" disabled={!grid || !!run?.answer.error || stale || running} onClick={()=>add('result')}>
        <Paperclip size={16}/>Приложить результат
      </button>
      {plan && !stale ? <button className="btn soft" onClick={()=>add('plan')}>Приложить план JSON</button> :
        <button className="link" disabled={!session.ready || !code.trim() || running} onClick={()=>execute(true)}
          title="EXPLAIN (FORMAT JSON) без ANALYZE">Получить план JSON</button>}
      {session.sandbox && <button className="link" disabled={!run?.journal?.length || stale || running}
        onClick={()=>add('journal')}>Приложить протокол</button>}
      <ResultTools grid={grid}/>
    </div>
    {session.sandbox && <p className="sub">В протокол попадут события запуска из редактора этого этапа в текущей песочнице. Текст SQL в журнале не хранится.</p>}
  </section>
}
