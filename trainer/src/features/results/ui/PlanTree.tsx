import {useEffect, useRef, useState} from 'react'
import {ArrowRight, CornerDownRight} from 'lucide-react'
import {buffers, execution, fieldText, measurement, type Fields, type PlanNode, type PlanRun} from '../model/plans'
import {operation} from '../model/operations'

export function showField(value: unknown) {
  if (value === undefined) return 'нет данных'
  if (typeof value === 'string') return value || '""'
  try {return JSON.stringify(value, null, 2)}
  catch {return 'См. исходный JSON'}
}

function RawFields({fields, skip, label}: {fields: Fields; skip: string; label: string}) {
  const [open, setOpen] = useState(false)
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{label}</summary>
    {open && <pre tabIndex={0}>{showField(Object.fromEntries(Object.entries(fields).filter(([key]) => key !== skip)))}</pre>}
  </details>
}

export function PlanInfo({run, steps}: {run: PlanRun; steps?: (sql: string) => void}) {
  const {input, documents, error} = run
  const sql = input.sql || (documents.length === 1 ? fieldText(documents[0], 'Query Text') : '')
  return <div className="plan-info">
    <strong>{input.source || 'Источник не указан'}</strong>
    <p>Версия сервера · {input.server || 'не указана'}</p>
    <p>Условия · {input.conditions || 'не указаны'}</p>
    {documents.map((doc, i) => <div key={i}>
      {documents.length > 1 && <b>Дерево №{i + 1}</b>}
      <p>Планирование, мс · {showField(doc['Planning Time'])}  ·  Выполнение, мс · {showField(doc['Execution Time'])}</p>
      {'Settings' in doc && <details>
        <summary>Параметры PostgreSQL</summary>
        <pre tabIndex={0}>{showField(doc.Settings)}</pre>
      </details>}
      {Object.keys(doc).some(k => k !== 'Plan') &&
        <RawFields fields={doc} skip="Plan" label="Сведения о запуске"/>}
    </div>)}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <details open={!!error} className="plan-raw">
      <summary>Исходный JSON</summary>
      <pre tabIndex={0}>{input.raw}</pre>
    </details>
    {sql && <div className="actions">
      {steps && <button className="link" onClick={() => steps(sql)}>Запрос по шагам <ArrowRight size={14}/></button>}
      <details>
        <summary>Текст запроса</summary>
        <pre tabIndex={0}>{sql}</pre>
      </details>
    </div>}
  </div>
}

type TreeProps = {
  nodes: PlanNode[]
  side: number
  selected: number
  select: (id: number) => void
  pairs?: Map<number, number>
  ambiguous?: Set<number>
}

export function PlanTree({nodes, side, selected, select, pairs, ambiguous}: TreeProps) {
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = list.current!
    const item = box.children[selected] as HTMLElement
    if (!item) return
    const top = item.offsetTop
    if (top < box.scrollTop || top + item.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTop = top - box.clientHeight / 2
    }
  }, [selected])
  return <div className="plan-tree" ref={list} role="group" aria-label={'Дерево плана ' + side}>
    {nodes.map(node => {
      const pair = pairs?.get(node.id)
      const parent = node.parent === undefined ? 'корень' : 'из №' + (node.parent + 1)
      return <button key={node.id} className="plan-node" aria-pressed={node.id === selected}
        onClick={() => select(node.id)} style={{paddingLeft: 10 + Math.min(node.depth, 9) * 12}}>
        <span className="plan-node-title">
          {node.depth > 0 && <CornerDownRight aria-hidden size={14}/>}
          <b>№{node.id + 1} {node.title}</b>
          <small> · {parent}</small>
        </span>
        <span>{'Plan Rows' in node.fields && <>Оценка строк · {measurement(node.fields, 'Plan Rows')}  ·  </>}{execution(node.fields)}</span>
        {pairs && <span className={pair === undefined ? 'warn-text' : 'accent'}>
          {pair !== undefined ? '↔ №' + (pair + 1) : ambiguous?.has(node.id) ? 'Выбери пару' : 'Без пары'}
        </span>}
      </button>
    })}
  </div>
}

const metrics: Record<string, string> = {
  'Plan Rows': 'Оценка строк за запуск',
  'Actual Rows': 'Строк в среднем за запуск',
  'Actual Loops': 'Запуски (loops)',
  'Actual Startup Time': 'До первой строки, мс',
  'Actual Total Time': 'До завершения, мс',
  'Startup Cost': 'Начальная стоимость',
  'Total Cost': 'Общая стоимость',
  'Workers Planned': 'Рабочих процессов в плане',
  'Workers Launched': 'Рабочих процессов запущено',
}

function Metrics({fields, worker = false}: {fields: Fields; worker?: boolean}) {
  const used = Object.entries(buffers).filter(([key]) => key in fields)
  return <>
    <p className="plan-status">{execution(fields)}</p>
    <dl>
      {Object.entries(metrics).map(([key, title]) => {
        if ((worker || key.includes('Cost') || key.includes('Workers')) && !(key in fields)) return null
        const skipped = fields['Actual Loops'] === 0 && key.startsWith('Actual') && key !== 'Actual Loops'
        return <div key={key}>
          <dt title={key}>{title}</dt>
          <dd>{skipped ? 'нет запусков' : showField(measurement(fields, key))}</dd>
        </div>
      })}
    </dl>
    <b>Буферы, блоков</b>
    {used.length ? <dl>
      {used.map(([key, title]) => <div key={key}>
        <dt title={key}>{title}</dt><dd>{measurement(fields, key)}</dd>
      </div>)}
    </dl> : <span> · нет данных</span>}
  </>
}

export function NodeDetails({node}: {node: PlanNode}) {
  const fields = node.fields
  const workers = fields.Workers as Fields[] | undefined
  return <section className="plan-details">
    <h3>№{node.id + 1} {node.title}</h3>
    <p>{operation(node.type)}</p>
    {fields['Parallel Aware'] === true && <p>Узел координирует работу параллельных процессов.</p>}
    {['Operation', 'Join Type', 'Strategy', 'Index Cond', 'Hash Cond', 'Merge Cond', 'Join Filter', 'Filter',
      'Sort Key', 'Group Key', 'Recheck Cond'].map(key => key in fields &&
      <p key={key}><b>{key}</b> · <code>{showField(fields[key])}</code></p>)}
    <Metrics fields={fields}/>
    {!!workers?.length && <details>
      <summary>Рабочие процессы · {workers.length}</summary>
      {workers.map((worker, i) => <div key={i} className="plan-worker">
        <b>Рабочий процесс №{showField(worker['Worker Number'])}</b>
        <Metrics fields={worker} worker/>
      </div>)}
    </details>}
    <RawFields fields={fields} skip="Plans" label="Все поля узла"/>
  </section>
}
