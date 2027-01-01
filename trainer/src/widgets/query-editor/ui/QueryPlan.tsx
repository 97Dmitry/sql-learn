import {createContext, useContext, useRef, useState, type RefObject} from 'react'
import {createPortal} from 'react-dom'
import {ListTree, Square} from 'lucide-react'
import type {EditorHandle} from '../../../features/editor'
import {Plans, type PlanInput} from '../../../features/results'
import {when} from '../../../shared/lib'
import type {Grid, Run} from '../../../shared/sql'
import {Dialog, useFeedback} from '../../../shared/ui'
import type {EditorContext} from '../model/session'
import {PlanSteps} from './Steps'
import './query-plan.css'

export const PlanHistory = createContext<{
  recent: PlanInput[]
  remember: (plan:PlanInput)=>void
} | null>(null)

type Props = {
  context: EditorContext; value: string; editor: RefObject<EditorHandle|null>
  label?: string; button?: RefObject<HTMLButtonElement|null>
  run?: Run; index?: number
}

function readPlan(grid:Grid,source:string,sql?:string,server?:string,conditions?:string):PlanInput {
  const raw = grid.rows.map(r => r[0] ?? '').join('\n')
  return {raw,source,sql,server,conditions:[conditions,grid.clipped?'Сервер вернул сокращённый вывод.':''].filter(Boolean).join(' · ')}
}

export function PlanButton({context,value,editor,label,button,run,index=0}:Props) {
  const [dialog,open] = useState<{text:string;initial?:PlanInput}>()
  const history = useContext(PlanHistory)
  const [busy,wait] = useState(false)
  const [steps,show] = useState('')
  const active = useRef(false)
  const {session} = context
  const {confirm} = useFeedback()
  const title = label ?? 'План запроса'
  async function display() {
    const text = editor.current?.selection().sql ?? value
    const grid = run?.answer.grids[index]
    let initial:PlanInput|undefined
    if (run && grid?.columns[0]?.name==='QUERY PLAN') {
      // Attach only the text we can attribute to this exact execution.
      // An imported result without SQL remains usable on its own.
      let query:string|undefined
      try {
        const api = await import('../../../shared/steps')
        const analysis = await api.analyzeSQL(run.sql)
        const stmt = analysis.statements[grid.number-1] ?? (analysis.statements.length===1 ? analysis.statements[0] : undefined)
        if (stmt && 'ExplainStmt' in stmt.ast) query = (await api.explainSQL(stmt.sql,false)).sql
      } catch { /* The raw plan can still be inspected. */ }
      initial = readPlan(grid,run.source,query,session.server ?? '18',run.code===value?'Результат из редактора':'Прежняя версия запроса')
    }
    if (initial) history?.remember(initial)
    open({text,initial})
  }
  async function fetchPlan(analyze:boolean) {
    if (!dialog || active.current) return
    if (!session.ready) throw Error('Дождись подключения к базе или завершения текущего запроса.')
    if (!dialog.text.trim()) throw Error('Напиши запрос в редакторе или вставь готовый план.')
    const {explainSQL} = await import('../../../shared/steps')
    const {sql,command} = await explainSQL(dialog.text,analyze)
    if (analyze && !await confirm({title:'Выполнить EXPLAIN ANALYZE?',
      text:'PostgreSQL выполнит команду в текущем сеансе. Команда может изменить данные или удерживать блокировки. Проверь текст перед запуском.\n\n'+sql,
      danger:true,accept:'Выполнить команду'})) return
    active.current=true
    wait(true)
    try {
      const result = await session.query(command)
      if (!result) throw Error('План не получен. Проверь состояние сеанса.')
      if (result.error) throw Error([result.error.code,result.error.message,result.error.hint].filter(Boolean).join(' · '))
      const grid=result.grids[0]
      if (!grid) throw Error('Сервер не вернул таблицу с планом.')
      return readPlan(grid,result.source,sql,session.server ?? '18',
        (analyze?'EXPLAIN ANALYZE · BUFFERS':'EXPLAIN · без выполнения')+' · '+when(Date.now()))
    } finally {active.current=false;wait(false)}
  }
  return <>
    <button className="format sql-plan" aria-label={title} title={title} ref={button} onClick={display}>
      <ListTree size={17}/>{!label && <span>План</span>}
    </button>
    {dialog && createPortal(<Dialog className="query-plans" title="Планы выполнения" prefix={<ListTree size={20}/>}
      busy={busy} onClose={() => open(undefined)}>
      {busy && <button className="btn stop" onClick={session.cancel}><Square size={15}/>Остановить</button>}
      <Plans initial={dialog.initial} recent={history?.recent} remember={history?.remember}
        steps={show} fetchPlan={fetchPlan}/>
      {steps && <PlanSteps context={context} sql={steps} close={() => show('')}/>}
    </Dialog>,document.body)}
  </>
}
