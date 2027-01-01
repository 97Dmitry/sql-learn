import {useEffect, useRef, useState, type RefObject} from 'react'
import {createPortal} from 'react-dom'
import {ArrowLeft, ArrowRight, ListOrdered, MapPin, Play, Square} from 'lucide-react'
import {inputs} from '../../../entities/course'
import {runIsolated} from '../../../entities/database'
import type {EditorHandle} from '../../../features/editor'
import {StepRows} from '../../../features/results'
import {message} from '../../../shared/api'
import {when} from '../../../shared/lib'
import type {Fragment} from '../../../shared/sql'
import type {Analysis, TracePlan, TraceQuery, TraceStep} from '../../../shared/steps'
import {Dialog} from '../../../shared/ui'
import type {EditorContext} from '../model/session'
import './steps.css'

type Props = {
  context:EditorContext; value:string; editor:RefObject<EditorHandle|null>
  external?:boolean; label?:string; button?:RefObject<HTMLButtonElement|null>
}
type Snapshot = {
  analysis:Analysis; plan:TraceQuery; statement:number; traces:TraceStep[]
  source:string; session?:string; at:number; original:string; offset:number
}
type Selection = {step:number;row?:string}
type Options = Props & {fragment:Fragment; close:()=>void; saved:Snapshot[]; remember:(data:Snapshot)=>void}

export function StepsButton(props:Props) {
  const [fragment,open] = useState<Fragment>()
  const [saved,save] = useState<Snapshot[]>([])
  const label = props.label ?? 'Разобрать по шагам'
  return <>
    <button className="format sql-steps" ref={props.button} title={label} aria-label={label}
      onClick={() => open(props.editor.current?.selection() ?? {sql:props.value,offset:0,partial:false})}>
      <ListOrdered size={17}/>{!props.label && <span>Шаги</span>}
    </button>
    {fragment && createPortal(<Steps {...props} fragment={fragment} close={() => open(undefined)}
      saved={saved} remember={data => save(prev => [data,...prev].slice(0,3))}/>,document.body)}
  </>
}

export function PlanSteps({context,sql,close}:{context:EditorContext;sql:string;close:()=>void}) {
  const empty = useRef<EditorHandle>(null)
  const [saved,save] = useState<Snapshot[]>([])
  const [fragment] = useState({sql,offset:0,partial:false})
  return <Steps context={context} external value={sql} editor={empty} close={close} saved={saved} fragment={fragment}
    remember={s=>save(prev=>[s,...prev].slice(0,3))}/>
}

function Steps({context:{session,tables},value,editor,fragment,close,saved,remember,external}:Options) {
  const area = useRef<HTMLDivElement>(null)
  const [partial,restrict] = useState(fragment.partial)
  const sql = partial ? fragment.sql : value
  const offset = partial ? fragment.offset : 0
  const [analysis,analyzed] = useState<Analysis>()
  const [statement,choose] = useState(0)
  const [selection,select] = useState<Selection>({step:0})
  const [source,pick] = useState(-1)
  const [plan,prepare] = useState<TracePlan>()
  const [failure,fail] = useState('')
  const [busy,wait] = useState(false)
  const active = useRef<AbortController|null>(null)
  const [past,show] = useState<Snapshot>()
  const [started,stamp] = useState<number>()
  const cached = saved.find(s => (!s.session || s.session===session.source) && s.statement===statement && s.analysis.sql===sql && s.original===value && s.offset===offset)
  const result = past ?? cached
  const current = past?.analysis ?? analysis
  const index = past?.statement ?? statement
  const steps = current?.steps.filter(s => current.scopes[s.scope].statement===index) ?? []
  const step = steps.find(s => s.id===selection.step) ?? steps[0]
  const scope = step && current?.scopes[step.scope]
  const position = steps.indexOf(step)
  const old = !!past && (past.original!==value || past.analysis.sql!==sql || past.offset!==offset)
  const changed = !!result?.session && result.session!==session.source
  const previous = saved.find(s => s!==result && s.analysis.sql===result?.analysis.sql && s.statement===result?.statement)
  const trace = result?.plan.sources.find(s => s.id===step?.id)
  const error = current?.error

  useEffect(() => {
    let mounted = true
    analyzed(undefined)
    prepare(undefined)
    fail('')
    void import('../../../shared/steps').then(async api => {
      const parsed = await api.analyzeSQL(sql,tables)
      if (!mounted) return
      analyzed(parsed)
      prepare(api.planTrace(parsed,statement))
      // If an inner SELECT was highlighted, keep it in sight when opening
      // the surrounding statement and its dependencies.
      const inner = !partial && fragment.partial ? parsed.scopes.filter(s => s.statement===statement &&
        s.from<=fragment.offset && s.to>=fragment.offset+fragment.sql.length).sort((a,b)=>a.to-a.from-(b.to-b.from))[0] : undefined
      const first = parsed.steps.find(s => inner ? s.scope===inner.id : parsed.scopes[s.scope].statement===statement)
      select({step:first?.id ?? 0})
    }).catch(e => {if (mounted) fail(message(e))})
    return () => {mounted=false}
  },[sql,statement,fragment,partial,tables])
  useEffect(() => () => active.current?.abort(),[])

  async function execute() {
    if (!analysis || !plan || 'reason' in plan || active.current || past) return
    const action = new AbortController()
    active.current=action
    wait(true)
    fail('')
    try {
      const api = await import('../../../shared/steps')
      if (action.signal.aborted) return
      const input = inputs[source]
      const answer = input ? await runIsolated(source,plan.sql,action.signal,!!session.events) : await session.query(plan.sql)
      if (action.signal.aborted) return
      if (!answer) throw Error('Не удалось получить таблицы. Проверь подключение к базе.')
      if (answer.error) throw Error([answer.error.code,answer.error.message,answer.error.hint].filter(Boolean).join(' · '))
      if (answer.grids.length!==1) throw Error('Сервер не вернул данные для разбора.')
      const traces = api.decodeTrace(plan,answer.grids[0])
      const connection = 'source' in answer ? String(answer.source) : session.source
      const at = Date.now()
      remember({analysis,plan,statement,traces,source:input?.title ?? connection,session:input?undefined:connection,at,original:value,offset})
      stamp(at)
    } catch (e) {if (!action.signal.aborted) fail(message(e))}
    finally {
      if (active.current===action) {active.current=null;wait(false)}
    }
  }
  async function stop() {
    if (source<0) await session.cancel()
    else active.current?.abort()
  }
  function locate(pos:number) {
    close()
    requestAnimationFrame(() => editor.current?.locate(offset+pos))
  }
  function jump(id:number) {
    area.current?.scrollTo(0,0)
    select({step:id})
  }
  function scopeLink(id:number) {
    const target = steps.find(s => s.scope===id)
    return target && current && <button className="link" key={id} onClick={() => jump(target.id)}>{current.scopes[id].label} · {id+1}</button>
  }
  return <Dialog title="Разбор по шагам" prefix={<ListOrdered size={20}/>} onClose={close} className="step-dialog" busy={busy}>
    <div className="step-toolbar inline wrap">
      {fragment.partial && <select aria-label="Область разбора" disabled={busy || !!past} value={partial?'part':'all'}
        onChange={e => {restrict(e.target.value==='part');choose(0)}}>
        <option value="part">Выделенный фрагмент</option><option value="all">Весь текст</option>
      </select>}
      {analysis && analysis.statements.length>1 && !past &&
        <select aria-label="Команда для разбора" value={statement} disabled={busy} onChange={e => choose(+e.target.value)}>
          {analysis.statements.map((s,i) => <option value={i} key={i}>{i+1} · {s.sql.slice(0,64)}</option>)}
        </select>}
      {!!saved.length && <select aria-label="Сохранённые результаты шагов" value={past?saved.indexOf(past):-1} disabled={busy}
        onChange={e => {show(saved[+e.target.value]);jump(0);fail('')}}>
        <option value="-1">Текущий запрос</option>
        {saved.map((t,i) => <option key={i} value={i}>{when(t.at)} · {t.source}{t.original!==value?' · прежний текст':''}</option>)}
      </select>}
      {!past && <>
        <select className="push" aria-label="Данные для разбора" value={source} disabled={busy} onChange={e => pick(+e.target.value)}>
          <option value="-1">Текущий сеанс · {session.source}</option>
          {inputs.map((t,i) => <option value={i} key={i}>Отдельная база · {t.title}</option>)}
        </select>
        {busy ? <button className="btn stop" onClick={stop}><Square size={15}/>Остановить</button> :
          <button className="btn primary" disabled={!plan || 'reason' in plan || (source<0 && !session.ready)} onClick={execute}>
            <Play size={15}/>Показать строки
          </button>}
      </>}
    </div>
    <div ref={area} className="step-content scroll">
      {failure && <p className="step-warning" role="alert">{failure}</p>}
      {!current && !failure && <p>Разбираем текст запроса…</p>}
      {!past && source>=0 && <p className="sub">{inputs[source].instruction}</p>}
      {error && <section className="step-warning" role="alert">
        <p>Ошибка в позиции {Array.from(sql.slice(0,error.from)).length+1} · {error.message}</p>
        <pre>{sql.slice(0,error.from)}<mark>{sql.slice(error.from,error.to) || ' '}</mark>{sql.slice(error.to)}</pre>
        {!external && <button className="link" onClick={() => locate(error.from)}>К месту ошибки</button>}
      </section>}
      {!error && !past && plan && 'reason' in plan && <p className="step-warning">{plan.reason}</p>}
      {!error && !past && !result && !!step && !('reason' in (plan ?? {})) && <p className="sub">Чтобы увидеть строки на каждом шаге, нажми «Показать строки». Тренажёр выполнит один запрос для выбранной команды.</p>}
      {!past && !cached && saved.some(s => s.original===value && s.session && s.session!==session.source) &&
        <p className="sub">Для этого запроса есть результаты из другого сеанса. Выбери их в списке запусков.</p>}
      {!past && !cached && saved.some(s => s.original!==value) && <p className="step-warning">После запуска текст изменился. Прежние результаты доступны в списке запусков.</p>}
      {result && <p className={old||changed?'step-warning':'sub'} role="status">
        {old && 'Результаты относятся к прежнему тексту. '}{changed && 'Сеанс изменился. '}
        {result.at===started?'Получены таблицы':'Сохранённые таблицы'} · {result.source} · {when(result.at)}
      </p>}
      {current && step && scope && <div className="step-layout">
        <nav className="step-nav" aria-label="Логические шаги">
          {steps.map((s,i) => <button key={s.id} aria-current={step===s?'step':undefined} data-kind={s.kind} onClick={() => jump(s.id)}>
            <span>{i+1}</span><div><b>{s.title}</b><small>{current.scopes[s.scope].label} · {s.scope+1}</small></div>
          </button>)}
        </nav>
        <section className="step-main">
          <div className="inline wrap">
            <h3>{position+1}. {step.title}</h3>
            <div className="inline push">
              <button className="icon" aria-label="Предыдущий шаг" disabled={!position} onClick={() => jump(steps[position-1].id)}><ArrowLeft size={17}/></button>
              <button className="icon" aria-label="Следующий шаг" disabled={position===steps.length-1} onClick={() => jump(steps[position+1].id)}><ArrowRight size={17}/></button>
            </div>
          </div>
          <p>{step.explanation}</p>
          <pre className="step-sql">{step.sql}</pre>
          <div className="inline wrap">
            {!external && !old && <button className="link" onClick={() => locate(step.from)}><MapPin size={14}/>В редактор</button>}
            <details><summary>Команда целиком</summary><pre>{current.statements[index].sql}</pre></details>
          </div>
          {scope.parent!==undefined && <div className="inline wrap">Внешняя выборка {scopeLink(scope.parent)}</div>}
          {!!scope.depends.length && <div className="inline wrap">Зависит от {[...new Set(scope.depends)].map(scopeLink)}</div>}
          {!!scope.correlated.length && <p>Ссылки на внешние столбцы · {scope.correlated.join(', ')}</p>}
          {result && <StepRows key={result.at+'-'+step.id} steps={current.steps} traces={result.traces} inputs={trace?.from ?? []}
            prior={previous?.traces} selection={{...selection,step:step.id}} go={select}/>}
        </section>
      </div>}
    </div>
  </Dialog>
}
