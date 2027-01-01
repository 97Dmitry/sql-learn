import {useMemo, useRef, useState} from 'react'
import {ClipboardPaste, ListTree, Play} from 'lucide-react'
import {matchPlans, parsePlan, type Pair, type PlanInput, type PlanRun} from '../model/plans'
import {PlanComparison} from './PlanComparison'
import {NodeDetails, PlanInfo, PlanTree} from './PlanTree'
import './plans.css'

type Props = {
  initial?: PlanInput
  recent?: PlanInput[]
  remember?: (plan:PlanInput)=>void
  steps?: (sql: string) => void
  fetchPlan?: (analyze: boolean) => Promise<PlanInput | undefined>
}

function ImportPlan({add, busy}: {add: (input: PlanInput) => void; busy: boolean}) {
  const [raw, setRaw] = useState('')
  return <form className="plan-import" onSubmit={event => {
    event.preventDefault()
    if (!raw.trim() || busy) return
    const form = new FormData(event.currentTarget)
    const field = (name: string) => String(form.get(name) || '').trim()
    add({raw, source: field('source') || 'Вставленный JSON', server: field('server'),
      conditions: field('conditions'), sql: field('sql')})
    event.currentTarget.reset()
    setRaw('')
  }}>
    <label>План в формате JSON
      <textarea name="raw" value={raw} onChange={event => setRaw(event.target.value)} rows={5}
        spellCheck="false" aria-label="План в формате JSON" data-autofocus
        placeholder="Вставь полный вывод EXPLAIN (FORMAT JSON)"/>
    </label>
    <details>
      <summary>Добавить сведения о запуске</summary>
      <div className="plan-columns">
        <label>Источник<input name="source" placeholder="Например, PGlite"/></label>
        <label>Версия сервера<input name="server" placeholder="Например, PostgreSQL 18.2"/></label>
      </div>
      <label>Условия запуска<input name="conditions" placeholder="Укажи объём данных, индексы и настройки"/></label>
      <label>Текст запроса<textarea name="sql" spellCheck="false" rows={2}/></label>
    </details>
    <div className="actions">
      <button type="submit" className="btn primary" disabled={!raw.trim() || busy}>Добавить план</button>
      <span>При импорте тренажёр не выполняет запрос.</span>
    </div>
  </form>
}

function PlanView({left, right, steps, manual, setManual}: {
  left: PlanRun; right?: PlanRun; steps?: Props['steps']; manual: Pair[]; setManual: (pairs: Pair[]) => void
}) {
  const matches = useMemo(() => right?.nodes.length && left.nodes.length
    ? matchPlans(left.nodes, right.nodes, manual) : undefined, [left, right, manual])
  const [selected, select] = useState<Pair>(() => manual.at(-1) ?? {left: 0, right: matches?.forward.get(0) ?? 0})
  const runs = right ? [left, right] : [left]
  return <>
    <div className="plan-columns">
      {runs.map((run, i) => <div key={i} className="plan-pane">
        <h3>План {i + 1}</h3>
        <PlanInfo run={run} steps={steps}/>
        {!!run.nodes.length && <PlanTree nodes={run.nodes} side={i + 1}
          pairs={i ? matches?.reverse : matches?.forward}
          ambiguous={i ? matches?.ambiguousRight : matches?.ambiguousLeft}
          selected={i ? selected.right : selected.left}
          select={id => select({...selected, [i ? 'right' : 'left']: id})}/>}
      </div>)}
    </div>
    {matches && right && <PlanComparison {...{left, right, selected, select, manual, setManual, matches}}/>}
    {runs.some(run => run.nodes.length) && <>
      <div className="plan-columns">
        {runs.map((run, i) => <div key={i}>
          {!!run.nodes.length && <NodeDetails node={run.nodes[i ? selected.right : selected.left]}/>}
        </div>)}
      </div>
      <div className="plan-guide">
        <b>Как читать показатели</b>
        <p>Планировщик оценивает число строк за один запуск узла. После ANALYZE сравни оценку со средним результатом одного запуска. PostgreSQL округляет среднее, поэтому при нескольких запусках оно может быть нулевым, даже если узел вернул строки.</p>
        <p>Время указано в среднем за запуск. Оно включает работу дочерних узлов. Стоимость — оценка планировщика в условных единицах.</p>
        <p>Счётчики буферов уже учитывают все запуски узла и его дочерние операции. Они показывают обращения к блокам. Один блок может учитываться несколько раз.</p>
      </div>
    </>}
  </>
}

export function Plans({initial, recent=[], remember, steps, fetchPlan}: Props) {
  const [runs, setRuns] = useState(() => (initial ? [initial,...recent.filter(r=>r!==initial)] : recent).map(parsePlan))
  const [left, setLeft] = useState(0)
  const [right, setRight] = useState(-1)
  const [importing, setImporting] = useState(!runs.length)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pairs, setPairs] = useState<Record<string, Pair[]>>({})
  const history = useRef<HTMLSelectElement>(null)
  const paste = useRef<HTMLDivElement>(null)
  const current = left + '/' + right
  function add(input: PlanInput) {
    const run = parsePlan(input)
    if (runs.length && !runs[left].error) setRight(runs.length)
    else setLeft(runs.length)
    setRuns([...runs, run])
    remember?.(input)
    setImporting(false)
    setError('')
    requestAnimationFrame(() => history.current?.focus())
  }
  async function fetch(analyze: boolean) {
    if (!fetchPlan || busy) return
    setBusy(true)
    setError('')
    try {
      const result = await fetchPlan(analyze)
      if (result) add(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось получить план. Проверь запрос и повтори запуск.')
    } finally {setBusy(false)}
  }
  function choose(side: number, index: number) {
    if (side === 1) {
      if (index === right) setRight(left)
      setLeft(index)
    } else {
      if (index === left) setLeft(right)
      setRight(index)
    }
  }
  return <div className="plans scroll">
    <div className="actions">
      <button className="btn outline" aria-expanded={importing} onClick={() => {
        setImporting(!importing)
        if (!importing) requestAnimationFrame(() => paste.current?.querySelector('textarea')?.focus())
      }}><ClipboardPaste size={16}/>{importing ? 'Скрыть форму' : 'Вставить JSON'}</button>
      {fetchPlan && <>
        <button className="btn soft" disabled={busy} onClick={() => fetch(false)}>
          <ListTree size={16}/>Получить план
        </button>
        <button className="btn outline" disabled={busy} onClick={() => fetch(true)}>
          <Play size={15}/>Запустить EXPLAIN ANALYZE
        </button>
      </>}
    </div>
    {fetchPlan && <p className="warn-text">EXPLAIN ANALYZE выполнит исходную команду. Если команда меняет данные, изменения могут сохраниться.</p>}
    {busy && <p role="status">Получаем план…</p>}
    {error && <p className="bad-text" role="alert">{error}</p>}
    <div hidden={!importing} ref={paste}><ImportPlan add={add} busy={busy}/></div>
    <p>Редактор хранит последние 12 планов, пока ты работаешь в нём. {runs.length < 2
      ? 'Для сравнения добавь два плана.' : 'Выбери планы для сравнения и нажми на узел, чтобы посмотреть его показатели.'}</p>
    {!!runs.length && <>
      <div className="plan-columns">
        {[1, 2].map(side => <label key={side} className="plan-picker">План {side}
          <select ref={side === 1 ? history : undefined} aria-label={'План ' + side}
            disabled={runs.length < 2 && side === 2}
            value={side === 1 ? left : right} onChange={e => choose(side, Number(e.target.value))}>
            {side === 2 && <option value={-1}>Без сравнения</option>}
            {runs.map((run, i) => <option key={i} value={i} disabled={side === 2 && right < 0 && i === left}>
              №{i + 1} · {run.input.source} · {run.error ? 'Ошибка JSON' : run.nodes[0].title}
            </option>)}
          </select>
        </label>)}
      </div>
      <PlanView key={current} left={runs[left]} right={runs[right]} steps={steps}
        manual={pairs[current] || []} setManual={manual => setPairs({...pairs, [current]: manual,
          [right + '/' + left]: manual.map(pair => ({left: pair.right, right: pair.left})),
        })}/>
    </>}
  </div>
}
