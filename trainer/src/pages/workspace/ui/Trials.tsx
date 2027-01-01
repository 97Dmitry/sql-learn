import {useEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {CheckCircle2, CircleAlert, FlaskConical, Play, Square} from 'lucide-react'
import {checkTrial, compareObservation, fingerprint, useCourse, type Exercise, type TrialPart, type TrialPlan} from '../../../entities/course'
import {runIsolated, useDatabaseStatus} from '../../../entities/database'
import {useProgress, useStore, type Evidence} from '../../../entities/profile'
import {Prose} from '../../../features/reading'
import {Difference, TableView} from '../../../features/results'
import {QueryEditor, type EditorHandle} from '../../../widgets/query-editor'
import {message} from '../../../shared/api'
import {rowText, when} from '../../../shared/lib'
import type {Fragment, Grid, Run} from '../../../shared/sql'
import {Dialog, useFeedback} from '../../../shared/ui'
import './trials.css'

const labels = {
  match:'Совпало', mismatch:'Расхождение', error:'Ошибка', observed:'Выполнено без сверки', manual:'Записано наблюдение',
}
const title = (ev?: Pick<Evidence, 'status'|'separate'>) => ev ?
  (ev.separate ? 'Копия · ' : '') + labels[ev.status] : 'Не проверено'
const stamp = (index: number, input: number) => index + '/' + input

type Props = {training?:string; item: Exercise; run?: Run; selection: () => Fragment}
type RecordSet = {answer: string; version: string; log: Evidence[]}
type Sample = {separate: boolean; grid?: Grid; control?: Grid; detail: string; status: Evidence['status']}

export function Trials({item, run, selection, training}: Props) {
  const {profile} = useProgress()
  const {task, practice} = item
  const plan = task.trials
  const work = profile.tasks[task.id]
  const store = useStore()
  const code = training ?? store.get(task.id).code
  const [dialog, open] = useState<{start:number; source:number; sql:string; hash:string; plan:TrialPlan; code:string}>()
  const [identity, setIdentity] = useState<{code:string; plan:TrialPlan; answer:string; version:string}>()
  const [error, fail] = useState('')
  useEffect(() => {
    open(undefined)
    if (!plan) return
    let current = true
    Promise.all([fingerprint(code), fingerprint([task.id, practice.intro, practice.blockIntros, task.text, plan])])
      .then(([answer,version]) => {if (current) setIdentity({code, plan, answer, version})})
      .catch(() => {if (current) fail('Не удалось подготовить проверку. Открой тренажёр в актуальной версии Chrome или Edge.')})
    return () => {current = false}
  }, [code, task, practice, plan])
  if (!plan) return null
  const valid = identity?.code === code && identity.plan === plan
  const log = valid && training === undefined ? work?.evidence?.filter(e => e.answer === identity.answer && e.version === identity.version) ?? [] : []
  if (valid && training !== undefined) {
    for (const e of work?.study ?? []) {
      if (e.kind !== 'trial' || e.answer !== identity.answer || e.version !== identity.version) continue
      if (log.some(v => v.part===e.part && v.input===e.input)) continue
      log.push({...e,skill:plan.skill,status:e.result,separate:!!e.separate})
    }
  }
  const pending = plan.parts.flatMap((p,i) => p.inputs.flatMap((_,j) =>
    log.some(e => e.part === i && e.input === j && !['observed','error'].includes(e.status)) ? [] : [{start:i,source:j}]))
  const total = plan.parts.reduce((n,p) => n+p.inputs.length,0)
  async function show() {
    if (!plan) return
    const sql = selection().sql
    open({...pending[0] ?? {start:0,source:0}, sql, code, plan, hash:await fingerprint([sql,''])})
  }
  return <section className="trials-summary" data-task={task.id}>
    <div className="inline wrap">
      <strong>Проверка по частям</strong>
      <button className="btn soft push" disabled={!valid} onClick={show}>
        <FlaskConical size={16}/>Проверить на разных данных
      </button>
    </div>
    {error && <p className="danger-text">{error}</p>}
    <p className="sub">Осталось проверок — {pending.length} из {total}. Самопроверка не влияет на оценку.</p>
    {log.length > 0 && <details>
      <summary>Результаты по частям</summary>
      {plan.parts.map((p,i) => <p key={i}>{p.label} · {p.inputs.map((t,j) =>
        t.title + ' — ' + title(log.find(e => e.part === i && e.input === j))).join(' · ')}</p>)}
    </details>}
    {dialog?.plan === plan && dialog.code === code && valid && createPortal(<TrialDialog training={training} item={item} plan={plan}
      start={dialog.start} source={dialog.source} hash={dialog.hash} sql={dialog.sql}
      run={run?.code === code && !run.sandbox ? run : undefined} records={{...identity,log}} close={() => open(undefined)}/>, document.body)}
  </section>
}

type TrialProps = {training?:string; item: Exercise; plan: TrialPlan; records: RecordSet; start: number; source: number; hash: string; sql: string; run?: Run; close: () => void}

function TrialDialog({training, item, plan, records, start, source, hash, sql, run, close}: TrialProps) {
  const {profile} = useProgress()
  const store = useStore()
  const course = useCourse()
  const {info} = useDatabaseStatus()
  const {notify, confirm} = useFeedback()
  const [index, select] = useState(start)
  const [input, setInput] = useState(source)
  const [drafts, setDrafts] = useState<Record<string,string>>({})
  const [notes, write] = useState<Record<string,string[]>>({})
  const [samples, setSamples] = useState<Record<string,Sample>>({})
  const [busy, setBusy] = useState(false)
  const [compare, setCompare] = useState(false)
  const [control, setControl] = useState(false)
  const editor = useRef<EditorHandle>(null)
  const active = useRef<AbortController | null>(null)
  const {task} = item
  const part = plan.parts[index]
  const test = part.inputs[input]
  const key = stamp(index, input)
  const draftKey = (part.adapt ? key : String(index))
  const own = draftKey + '/control'
  const code = drafts[draftKey] ?? sql
  const other = drafts[own] ?? ''
  const draft = control ? other : code
  const sample = samples[key]
  const base = samples[stamp(index,0)]?.grid
  const left = sample?.control ?? (input ? base : undefined)
  const ready = input === 0 && test.rules?.length && !part.events && run && !run.answer.error && run.answer.grids.length === 1 && run.sql === code
    ? run.answer.grids[0] : undefined
  const original = useRef(training ?? store.get(task.id).code)
  const mounted = useRef(true)
  useEffect(() => {mounted.current = true; return () => {mounted.current = false}}, [])
  const current = () => mounted.current && (training !== undefined ||
    store.get(task.id).code === original.current && store.value.current === task.id)
  const prior = (i:number,j:number) => records.log.find(e => e.part === i && e.input === j)
  const saved = (i:number,j:number) => {
    const entry = prior(i,j)
    return entry?.notes || entry?.query === hash ? entry : undefined
  }
  const previous = saved(index,input)
  const modified = (i: number, j: number) => {
    const k = plan.parts[i].adapt ? stamp(i,j) : String(i)
    return drafts[k] !== undefined || drafts[k + '/control'] !== undefined
  }
  useEffect(() => () => active.current?.abort(), [])
  function stop() {
    active.current?.abort()
    active.current = null
    setBusy(false)
  }
  const body = useRef<HTMLElement>(null)
  useEffect(() => {
    body.current?.scrollTo(0,0)
    document.querySelector('.trial-list [aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }, [index,input])
  function change(i:number,j:number) {
    stop()
    setCompare(false)
    setControl(false)
    select(i)
    setInput(j)
  }
  function edit(value: string) {
    stop()
    setCompare(false)
    setDrafts(d => ({...d, [control ? own : draftKey]:value}))
    setSamples(old => {
      const next = {...old}
      for (let j=0; j<part.inputs.length; j++) if (!part.adapt || j === input) delete next[stamp(index,j)]
      return next
    })
  }
  async function dismiss() {
    stop()
    if ((Object.keys(drafts).length || Object.keys(notes).length) && !await confirm({title:'Закрыть проверку?',
      text:'При закрытии окна ты потеряешь несохранённые наблюдения и правки в копии запроса. Ответ в задании останется прежним.',
      accept:'Закрыть проверку'})) return
    close()
  }
  function record(j:number, status:Evidence['status'], detail:string, query:string, separate=false, notes?:string[]) {
    if (!current()) return
    if (training !== undefined) {
      store.study(task.id,{kind:'trial',part:index,input:j,at:Date.now(),result:status,separate,
        detail:(notes?.join(' · ') || detail).slice(0,480),version:records.version,answer:records.answer,query})
      return
    }
    store.observe(task.id, {part:index, input:j, at:Date.now(), status, separate, notes, detail:detail.slice(0,480),
      skill:plan.skill.slice(0,120), version:records.version, answer:records.answer, query})
  }
  async function isolated(j: number, text: string, signal: AbortSignal) {
    const result = await runIsolated(j,text,signal,part.events)
    if (result.error) throw new Error([result.error.code,result.error.message].filter(Boolean).join(' · '))
    if (!result.grids[0]?.columns.length) throw new Error('Запрос не вернул таблицу. Выполни один запрос SELECT.')
    return result.grids[0]
  }
  const separate = code !== sql || sql !== original.current || !!other.trim()
  async function execute(indices: number[], existing?: Grid) {
    if (active.current || !code.trim()) return
    const action = new AbortController()
    active.current = action
    setBusy(true)
    setControl(false)
    setCompare(false)
    try {
      const query = await fingerprint([code,other])
      for (const j of indices) {
        if (action.signal.aborted || !current()) break
        setInput(j)
        let value: Sample
        try {
          const grid = existing ?? await isolated(j, code, action.signal)
          const controlGrid = !existing && !part.inputs[j].rules?.length && other.trim() ? await isolated(j,other,action.signal) : undefined
          const issue = await checkTrial(part,j,grid,controlGrid)
          const status = issue === undefined ? 'observed' : issue ? 'mismatch' : 'match'
          const detail = issue ?? 'Добавь контрольный запрос или проверь результат самостоятельно.'
          value = {separate,status,grid,control:controlGrid,detail:detail || (controlGrid ?
            'Результаты совпали по заданным критериям. Убедись, что оба запроса соответствуют условию.' :
            'Для этого набора данных результат соответствует критериям проверки.')}
        } catch (e) {
          value = {separate,status:'error',detail:message(e)}
        }
        if (action.signal.aborted || !current()) break
        setSamples(old => ({...old, [stamp(index,j)]:value}))
        record(j,value.status,value.detail,query,separate)
      }
    } finally {if (active.current === action) stop()}
  }
  const session = {
    source:test.title, events:part.events, ready:!busy, sandbox:false, cancel:async () => stop(),
    async query(text:string) {
      if (active.current) return
      const next = new AbortController()
      active.current=next
      try {
        const answer = await runIsolated(input,text,next.signal,part.events)
        if (!next.signal.aborted) return {...answer,source:test.title}
      } finally {if (active.current===next) active.current=null}
    },
  }
  return <Dialog title="Проверка на разных данных" className="trials" prefix={<FlaskConical size={20}/>} onClose={dismiss}>
    <div className="trial-layout">
      <aside className="trial-list scroll" aria-label="Части ответа">
        <h3>{plan.skill}</h3>
        {plan.parts.map((p,i) => <div key={i}>
          <strong>{i+1}. {p.label}</strong>
          {p.inputs.map((t,j) => {
            const result = samples[stamp(i,j)] ?? (modified(i,j) ? undefined : prior(i,j))
            return <button key={j} aria-pressed={i===index && j===input} onClick={() => change(i,j)}>
              {t.title}
              <small data-state={result?.status}>{i===index && j===input && busy ? 'Выполняется' : result ? title(result) : 'Не проверено'}</small>
            </button>
          })}
        </div>)}
      </aside>
      <section className="trial-body scroll" ref={body}>
        <div className="trial-heading">
          <h3>{part.label} · {test.title}</h3>
          <p>{part.criteria}</p>
          {part.kind === 'rows' && !test.rules?.length && <p>Реши ту же задачу другим способом на вкладке «Контрольный запрос». Тренажёр сравнит названия столбцов, значения в строках и число повторов каждой строки. {part.controlKeys?.length
            ? 'Порядок строк тренажёр проверит по ключу сортировки (номера столбцов — ' + part.controlKeys.map(k => k+1).join(', ') + ').'
            : 'Если в условии задан порядок строк, проверь его отдельно.'}</p>}
          <div className="trial-input">{part.kind === 'reason' && !item.practice.path.startsWith('personal/')
            ? <Prose text={test.instruction} path={item.practice.path}/> : test.instruction}</div>
          <details><summary>Условие и общие требования</summary>
            {[...(task.number ? [item.practice.intro,item.practice.blockIntros?.[task.block]] : []),task.text].filter(Boolean).map((text,i) => <Prose key={i} path={item.practice.path} text={text!}/>)}
          </details>
        </div>
        {part.kind !== 'rows' ? <Observation key={key} part={part} saved={previous} drafts={notes[key]} edit={values => write(n => ({...n,[key]:values}))}
          record={async (values,ok) => {
            record(input,ok?'manual':'mismatch',ok?'Записано наблюдение.':'Наблюдение расходится с прогнозом.',await fingerprint(values),false,values)
            write(old => {const next={...old}; delete next[key]; return next})
          }}/> : <>
          {!test.rules?.length && <div className="tabs">
            <button aria-pressed={!control} onClick={() => setControl(false)}>Твой запрос</button>
            <button aria-pressed={control} onClick={() => setControl(true)}>Контрольный запрос</button>
          </div>}
          <div className="code-area">
            <QueryEditor key={draftKey + control} ref={editor} value={draft} label={control ? 'Контрольный запрос' : 'Запрос для проверки'}
              settings={profile.settings} tables={course.data.tables} related={course.tables(task)} signatures={info?.signatures}
              filename={control ? 'контроль.sql' : 'проверка.sql'} index={0} session={session}
              onChange={edit} onNotice={notify} onRun={() => execute([input])}
              onSave={() => notify('Правки в копии запроса не сохраняются. Скопируй нужный текст перед закрытием окна.')}/>
          </div>
          <div className="trial-actions inline wrap">
            {busy ? <button className="btn stop" onClick={stop}><Square size={14}/>Отменить проверку</button> : <>
              <button className="btn primary" disabled={!code.trim() || control && !other.trim()} onClick={() => execute([input])}><Play size={15}/>{other.trim() ? 'Выполнить оба запроса' : 'Выполнить и проверить'}</button>
              {!part.adapt && <button className="btn soft" disabled={!code.trim()} onClick={() => execute([0,1,2])}>Все три набора</button>}
              <button className="link" onClick={() => {
                const f=editor.current!.selection()
                if (f.partial) edit(f.sql)
                else notify('Выдели в копии запроса одну команду.')
              }}>Оставить выделение</button>
              {ready && <button className="link" onClick={() => execute([0],ready)}>Сверить готовый результат</button>}
            </>}
          </div>
          <p className="sub">Для каждого запуска тренажёр создаёт отдельную базу и выполняет запрос от имени sql_student. Правки в этом окне не меняют ответ в задании.</p>
          <div role="status" className="trial-verdict">
            {busy ? 'Выполняется проверка…' : sample ?
              <><strong data-state={sample.status}>{sample.status === 'match' ? <CheckCircle2 size={16}/> : <CircleAlert size={16}/>}
                {title(sample)}{sample.grid && ' · ' + rowText(sample.grid.count)}</strong> {sample.detail}</> :
              previous && !modified(index,input) ? <>{title(previous)} · {when(previous.at)} · {previous.detail}</> :
              prior(index,input) && !modified(index,input) ? 'Сохранённый результат относится к другой версии запроса. Проверь текущую версию.' :
              'Запрос ещё не проверен.'}
          </div>
          {!busy && sample?.grid && <>
            {left && <button className="link" onClick={() => setCompare(!compare)}>
              {compare ? 'Показать результат' : sample.control ? 'Сравнить с контрольным запросом' : 'Сравнить с исходным набором'}
            </button>}
            <div className="trial-grid">
              {compare && left ? <Difference left={left} right={sample.grid}/> : <TableView grid={sample.grid}/>}
            </div>
          </>}
        </>}
      </section>
    </div>
  </Dialog>
}

function Observation({part,saved,drafts,edit,record}: {
  part:TrialPart; saved?:Evidence; drafts?:string[]; edit:(values:string[]) => void
  record:(values:string[], ok:boolean) => Promise<void>
}) {
  const lab = part.kind === 'lab'
  const fields = lab ? ['Исходное состояние','Действия и порядок команд','Ожидаемый результат или SQLSTATE',
    'Что произошло на стенде','Состояние после отката или завершения опыта'] : ['Твоё объяснение']
  const values = fields.map((_,i) => drafts?.[i] ?? saved?.notes?.[i] ?? '')
  const complete = values.every(v => v.trim())
  const verified = lab ? compareObservation(values[2],values[3]) : undefined
  return <div className="trial-notes">
    {lab && <p>Используй стенд, указанный в задании. Если нужен только план запроса, выполни EXPLAIN без ANALYZE. Если проводишь измерения, укажи версию PostgreSQL, условия опыта и единицы измерения.</p>}
    {lab && <details><summary>Как проверить код ошибки или измерение</summary>
      <p>В поле «Ожидаемый результат или SQLSTATE» введи код ошибки в формате SQLSTATE 22012 или числовое условие, например &gt;= 2.
        В поле «Что произошло на стенде» укажи полученный код или число без единиц измерения. Для прогноза и результата используй одни и те же единицы.</p>
    </details>}
    {fields.map((label,i) => <label key={i}>{label}
      <textarea value={values[i]} onChange={e => edit(values.map((v,j) => i===j ? e.target.value : v))} maxLength={480} rows={lab?2:6}/>
    </label>)}
    {verified !== undefined && <p role="status" className={verified ? 'success-text' : 'warn-text'}>
      {verified ? 'Наблюдение соответствует прогнозу.' : 'Наблюдение расходится с прогнозом.'}
    </p>}
    <div className="inline wrap">
      <button className="btn soft" disabled={!complete || !drafts || verified === false} onClick={() => record(values,true)}>Сохранить наблюдение</button>
      {lab && <button className="link" disabled={!complete || !drafts} onClick={() => record(values,false)}>Отметить расхождение</button>}
      {saved && <span className="sub">{title(saved)} · {when(saved.at)}</span>}
    </div>
    <p className="sub">Тренажёр сохраняет записи в профиле. Обоснование и ход опыта проверь самостоятельно.</p>
  </div>
}
