import {useState} from 'react'
import {ArrowDown, ArrowUp} from 'lucide-react'
import type {Step, TraceRow, TraceStep} from '../../../shared/steps'
import {rowText} from '../../../shared/lib'
import {Difference} from './Difference'
import {ResultTools} from './Results'
import './steps.css'

type Selection = {step:number; row?:string}
type Link = {trace:TraceStep; row:TraceRow}
type Props = {
  steps:Step[]; traces:TraceStep[]; prior?:TraceStep[]; inputs:number[]
  selection:Selection; go:(to:Selection)=>void
}

const number = (id:string) => id.split('/').at(-1)

function Records({title,trace,row,select,excludedBy}:{title:string;trace:TraceStep;row?:string;select:(id:string)=>void;excludedBy?:number}) {
  const {grid,rows,omitted} = trace
  const excluded = excludedBy!==undefined
  const indices = rows.flatMap((r,i) => !excluded || r.excludedBy?.includes(excludedBy) ? [i] : [])
  return <section className="step-records">
    <div className="inline wrap">
      <h3>{title}</h3>
      <span>{!excluded && trace.lowerBound && 'Не менее '}{excluded ? rowText(indices.length) : rowText(grid.count)}</span>
      {trace.lowerBound && <span className="danger-text">Чтение ограничено. В таблице могут быть и другие строки.</span>}
      {!!omitted && <span className="danger-text">Вывод сокращён. Не показано {rowText(omitted)}.</span>}
      <ResultTools grid={grid}/>
    </div>
    <div className="step-table" tabIndex={0} role="region" aria-label={title}>
      <table>
        <thead><tr><th>Строка</th>{grid.columns.map((c,i) => <th key={i}>{c.name}</th>)}</tr></thead>
        <tbody>{indices.map(i => {
          const entry = rows[i]
          return <tr key={entry.id} data-row={entry.id} aria-selected={row===entry.id} onClick={() => select(entry.id)}>
            <th><button aria-pressed={row===entry.id} onClick={() => select(entry.id)}>{number(entry.id)}</button>
              {entry.truth && <span data-truth={entry.truth}>{entry.truth}</span>}
              {entry.iteration!==undefined && <small>Итерация {entry.iteration}</small>}
              {entry.reason && <small>{entry.reason}</small>}
            </th>
            {grid.rows[i].map((v,j) => <td key={j}>{v===null ? <i>NULL</i> : v==='' ? <i>''</i> : v}</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
    {!indices.length && <p className="sub">{excluded ? 'Среди показанных строк нет исключённых.' : 'На этом шаге нет строк.'}</p>}
  </section>
}

export function StepRows({steps,traces,prior,inputs,selection,go}:Props) {
  const [excluded,filter] = useState(false)
  const [compare,setCompare] = useState('')
  const current = traces.find(t => t.step===selection.step)
  if (!current) return <p>Промежуточная таблица для этого шага не получена.</p>
  const sources = traces.filter(t => inputs.includes(t.step))
  const rows = new Map<string,Link>()
  const children:Link[] = []
  for (const trace of traces) for (const row of trace.rows) {
    rows.set(row.id,{row,trace})
    if (selection.row && row.parents.includes(selection.row)) children.push({trace,row})
  }
  const picked = rows.get(selection.row ?? '')
  const name = (trace:TraceStep) => (traces.indexOf(trace)+1) + '. ' + steps[trace.step].title
  const links = (ids:string[]) => ids.map(id => {
    const link = rows.get(id)
    return link ? <button className="link" key={id} onClick={() => go({step:link.trace.step,row:id})}>
      {name(link.trace)} · строка {number(id)}
    </button> : <span key={id}>Строка {number(id)} · за пределами вывода</span>
  })
  const ranked = ['union','except','intersect','distinct','distinctOn','order'].includes(steps[current.step].kind)
  const variants = [
    ...traces.filter(t => t!==current).map(t => ({id:'s'+t.step, label:name(t),trace:t})),
    ...(prior ?? []).map(t => ({id:'p'+t.step,label:'Прошлый запуск · '+(t.step+1),trace:t})),
  ]
  const baseline = variants.find(v => v.id===compare)
  const show = (id:string) => go({step:current.step,row:id})
  return <div className="step-data">
    <div className="inline wrap">
      <label className="inline">Сравнить с
        <select value={compare} onChange={e => setCompare(e.target.value)}>
          <option value="">Выбери шаг</option>
          {variants.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </label>
      {!!sources.length && <label className="inline">
        <input type="checkbox" checked={excluded} onChange={e => filter(e.target.checked)}/>Только исключённые на входе
      </label>}
    </div>
    {ranked && <p className="sub">При совпадении значений тренажёр различает экземпляры по порядку в таблице шага. Без однозначной сортировки порядок равных строк может измениться.</p>}
    {baseline && <Difference key={baseline.id} left={baseline.trace.grid} right={current.grid}/>}
    {picked ? <section className="row-origin">
      <div className="inline wrap"><b>Строка {number(picked.row.id)} · {name(picked.trace)}</b>
        <button className="link push" onClick={() => go({step:current.step})}>Снять выделение</button>
      </div>
      {picked.row.truth && <p>Условие · {picked.row.truth}</p>}
      {picked.row.reason && <p>{picked.row.reason}</p>}
      {picked.row.iteration!==undefined && <p>Итерация {picked.row.iteration}</p>}
      <div className="inline wrap"><ArrowUp size={15}/>Исходные строки
        {picked.row.parents.length ? links(picked.row.parents) : ' · нет связей в показанных данных'}</div>
      <div className="inline wrap"><ArrowDown size={15}/>Куда попала строка
        {children.length ? links(children.map(c => c.row.id)) : ' · нет связей в показанных данных'}</div>
      {picked.row.frame && <div className="inline wrap">Строки рамки окна
        {picked.row.frame.length ? links(picked.row.frame) : ' · пустая рамка'}</div>}
    </section> : <p className="sub">Выбери строку по её номеру, чтобы увидеть исходные строки и проследить, куда попал результат.</p>}
    {sources.map(t => <Records key={t.step} title={'Вход · '+name(t)} trace={t} row={selection.row} select={show} excludedBy={excluded ? current.step : undefined}/>)}
    <Records title="Результат шага" trace={current} row={selection.row} select={show}/>
  </div>
}
