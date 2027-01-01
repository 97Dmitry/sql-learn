import {useEffect, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, Play, Square} from 'lucide-react'
import {fingerprint, useCourse, type Exercise} from '../../../entities/course'
import {runIsolated, useDatabaseStatus} from '../../../entities/database'
import {useProgress, useStore} from '../../../entities/profile'
import {Rating} from '../../../features/knowledge'
import {Prose} from '../../../features/reading'
import {TableView} from '../../../features/results'
import {message} from '../../../shared/api'
import type {Training} from '../../../shared/navigation'
import type {Run} from '../../../shared/sql'
import {Dialog, Meter, useFeedback} from '../../../shared/ui'
import {QueryEditor, type EditorHandle} from '../../../widgets/query-editor'
import {Trials} from './Trials'
import './training.css'

type Props = {plan:Training; close:()=>void}

export function StudyRunner({plan,close}:Props) {
  const course = useCourse()
  const {confirm} = useFeedback()
  const [position,setPosition] = useState(0)
  const [drafts,write] = useState<Record<string,string>>({})
  const [finished,mark] = useState<Record<string,string>>({})
  const item = plan.items[position]
  const exercise = course.byID.get(item.task)
  const saved = (id:string) => finished[id] !== undefined && finished[id] === (drafts[id] ?? '')
  const done = plan.items.filter(t => saved(t.task)).length
  async function leave() {
    if (Object.entries(drafts).some(([id,code]) => code.trim() && !saved(id)) &&
      !await confirm({title:'Завершить занятие?',text:'Временные ответы исчезнут. Сохранённые версии и результаты останутся в истории навыка.',
        accept:'Завершить занятие'})) return
    close()
  }
  return <Dialog title={plan.title} className="training" onClose={leave}>
    <div className="training-head">
      <div className="inline wrap">
        <b>Задание {position+1} из {plan.items.length}</b>
        <span className="sub">Отмечено {done} из {plan.items.length}</span>
        <div className="inline push">
          <button className="link" disabled={!position} onClick={() => setPosition(position-1)}><ArrowLeft size={15}/>Назад</button>
          {position+1 < plan.items.length && <button className="link" onClick={() => setPosition(position+1)}>Дальше<ArrowRight size={15}/></button>}
          <button className="btn soft" onClick={leave}>Завершить</button>
        </div>
      </div>
      <Meter done={done} total={plan.items.length}/>
    </div>
    {exercise && <Attempt key={item.task} item={exercise} topic={item.topics.join(' · ')} reason={item.reason}
      code={drafts[item.task] ?? ''} change={value => write(prev => ({...prev,[item.task]:value}))}
      rated={saved(item.task)} rate={() => mark(prev => ({...prev,[item.task]:drafts[item.task] ?? ''}))}/>}
    {done === plan.items.length && <div className="training-end success-text" role="status">Все задания разобраны. Сроки повторения обновлены.</div>}
  </Dialog>
}

function Attempt({item,code,change,rate,rated,topic,reason}: {
  item:Exercise; code:string; change:(code:string)=>void; rate:()=>void; rated:boolean; topic:string; reason:string
}) {
  const {task,practice} = item
  const {profile} = useProgress()
  const course = useCourse()
  const store = useStore()
  const {info} = useDatabaseStatus()
  const {notify} = useFeedback()
  const editor = useRef<EditorHandle>(null)
  const [busy,wait] = useState(false)
  const [run,setRun] = useState<Run>()
  const [failure,fail] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(),[])
  const source = 'Тренировка · исходные данные'
  const events = task.trials?.parts.some(p => p.events)
  function stop() {
    active.current?.abort()
    active.current=null
    wait(false)
  }
  async function query(text:string) {
    if (active.current) return
    const action = new AbortController()
    active.current=action
    wait(true)
    try {
      const result = await runIsolated(0,text,action.signal,events)
      if (!action.signal.aborted) return {...result,source}
    } catch (e) {
      if (!action.signal.aborted) throw e
    } finally {if (active.current===action) stop()}
  }
  const selection = () => editor.current!.selection()
  async function execute() {
    const fragment = selection()
    if (!fragment.sql.trim() || active.current) return
    fail('')
    setRun(undefined)
    try {
      const answer = await query(fragment.sql)
      if (answer) setRun({answer,code,id:task.id,source,sandbox:false,...fragment})
    } catch (e) {fail(message(e))}
  }
  function edit(value:string) {
    stop()
    setRun(undefined)
    fail('')
    change(value)
  }
  return <div className="training-work scroll">
    <article>
      <div className="kicker">{task.number ? task.id : 'Разминка'} · {topic}</div>
      <p className="sub">{reason}</p>
      {task.number>0 && <details><summary>Общие условия практики</summary><Prose text={practice.intro} path={practice.path}/></details>}
      {practice.blockIntros?.[task.block] && <Prose text={practice.blockIntros[task.block]} path={practice.path}/>}
      <Prose text={task.text} path={practice.path}/>
      <details><summary>Критерии проверки</summary>
        {task.trials?.parts.map(p => <p key={p.label}><b>{p.label}</b> · {p.criteria}</p>)}
      </details>
      <Rating item={item} code={code} onRate={rate} expanded/>
      {rated && <p className="success-text">Результат сохранён. Дату повторения смотри в карте знаний.</p>}
    </article>
    <div className="training-answer">
      <p className="sub">Напиши ответ заново. Тренировка не изменит черновик и оценку за практику.</p>
      <div className="code-area">
        <QueryEditor ref={editor} value={code} filename="повторение.sql" label="Ответ на занятии" tables={course.data.tables}
          settings={profile.settings} related={course.tables(task)} signatures={info?.signatures} index={0} run={run}
          onChange={edit} onRun={execute} onNotice={notify} onSave={() => notify('Нажми «Сохранить версию» в разделе «Повторение».')}
          onCompare={async () => store.study(task.id,{at:Date.now(),kind:'comparison',answer:await fingerprint(code),detail:'Сравнение запросов на занятии'})}
          session={{source,events,ready:!busy,sandbox:false,query,cancel:async () => stop()}}/>
      </div>
      <div className="inline wrap">
        {busy ? <button className="btn stop" onClick={stop}><Square size={15}/>Остановить</button> :
          <button className="btn primary" onClick={execute} disabled={!code.trim()}><Play size={15}/>Выполнить запрос</button>}
        <span className="sub">Отдельная база · Только чтение</span>
      </div>
      {(failure || run?.answer.error) && <p className="danger-text" role="alert">{failure || run?.answer.error?.message}</p>}
      {run?.answer.grids[0] && <div className="training-result"><TableView grid={run.answer.grids[0]}/></div>}
      {!busy && <Trials training={code} item={item} selection={selection} run={run}/>}
    </div>
  </div>
}
