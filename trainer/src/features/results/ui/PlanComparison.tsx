import {useMemo} from 'react'
import {changes, matchPlans, moved, pairNodes, type Pair, type PlanNode, type PlanRun} from '../model/plans'
import {showField} from './PlanTree'

type ComparisonProps = {
  left: PlanRun
  right: PlanRun
  selected: Pair
  select: (pair: Pair) => void
  manual: Pair[]
  setManual: (pairs: Pair[]) => void
  matches: ReturnType<typeof matchPlans>
}

function position(node: PlanNode, nodes: PlanNode[]) {
  return node.parent === undefined ? 'корень дерева №' + (node.position + 1)
    : 'узел в позиции ' + (node.position + 1) + ' под №' + (node.parent + 1) + ' ' + nodes[node.parent].title
}

function ChangeTable({rows}: {rows: ReturnType<typeof changes>}) {
  if (!rows.length) return null
  return <div className="plan-fields scroll" tabIndex={0}>
    <table>
      <thead><tr><th>Поле</th><th>План 1</th><th>План 2</th><th>Разница (2 − 1)</th></tr></thead>
      <tbody>{rows.map(({key, before, after, delta}) =>
        <tr key={key}>
          <th scope="row">{key}</th>
          <td>{showField(before)}</td>
          <td>{showField(after)}</td>
          <td>{delta === undefined ? '—' : (delta > 0 ? '+' : '') + delta}</td>
        </tr>)}</tbody>
    </table>
  </div>
}

function RunChanges({left, right}: {left: PlanRun; right: PlanRun}) {
  const rows = useMemo(() => left.documents.map((doc, i) => right.documents[i]
    ? changes(doc, right.documents[i], 'Plan') : []), [left, right])
  if (!rows.some(row => row.length)) return null
  return <details>
    <summary>Различия в сведениях о запуске</summary>
    {rows.map((row, i) => !!row.length && <div key={i}>
      {rows.length > 1 && <b>Дерево №{i + 1} по порядку в выводе</b>}
      <ChangeTable rows={row}/>
    </div>)}
  </details>
}

export function PlanComparison({left, right, matches, selected, select, manual, setManual}: ComparisonProps) {
  const {forward, reverse, ambiguousLeft, ambiguousRight} = matches
  const summary = useMemo(() => left.nodes.map(a => {
    const id = forward.get(a.id)
    if (id === undefined) return {a}
    const b = right.nodes[id]
    return {a, b, moved: moved(a, b, forward), differences: changes(a.fields, b.fields)}
  }), [left, right, forward])
  const removed = left.nodes.length - forward.size
  const added = right.nodes.length - forward.size
  const ambiguous = ambiguousLeft.size + ambiguousRight.size
  const changed = summary.filter(item => item.moved || item.differences?.length).length
  const current = summary[selected.left]
  const paired = current.b?.id === selected.right
  const custom = manual.some(p => p.left === selected.left && p.right === selected.right)
  return <section className="plan-comparison">
    <h3>Сравнение планов</h3>
    <div className="plan-totals">
      <span>Пар узлов · <b>{forward.size}</b></span>
      <span>Пар с различиями · <b>{changed}</b></span>
      <span>Без пары в плане 1 · <b>{removed}</b></span>
      <span>Без пары в плане 2 · <b>{added}</b></span>
    </div>
    {!!ambiguous && <p className="warn-text">Несколько узлов подходят друг другу. Выбери по одному узлу в каждом дереве и нажми «Сопоставить узлы».</p>}
    <details className="plan-summary">
      <summary>Изменения дерева и пары узлов</summary>
      <p>Тренажёр сопоставляет уникальные операции с учётом имён объектов и псевдонимов. Для одной таблицы способ чтения может измениться.</p>
      {summary.map(({a, b, moved, differences}) => b ?
        <button className="plan-pair" key={a.id} onClick={() => select({left: a.id, right: b.id})}>
          <span>№{a.id + 1} {a.title} ↔ №{b.id + 1} {b.title}</span>
          <b>{moved === undefined ? 'Родители не сопоставлены. ' : moved && 'Изменилось положение. '}{differences.length ?
            'Различий в полях · ' + differences.length : 'Поля совпадают'}</b>
        </button>
        : <p key={a.id}>План 1 · №{a.id + 1} {a.title} · {ambiguousLeft.has(a.id) ? 'Выбери пару' : 'Без пары в плане 2'}</p>)}
      {right.nodes.filter(b => !reverse.has(b.id)).map(b =>
        <p key={b.id}>План 2 · №{b.id + 1} {b.title} · {ambiguousRight.has(b.id) ? 'Выбери пару' : 'Без пары в плане 1'}</p>)}
    </details>
    <RunChanges left={left} right={right}/>
    <div className="actions">
      <b aria-live="polite">План 1 · №{selected.left + 1} ↔ План 2 · №{selected.right + 1}</b>
      {paired ? <span className="success-text">{custom ? 'Сопоставлены вручную' : 'Сопоставлены автоматически'}</span>
        : <button className="btn soft" onClick={() => setManual(pairNodes(manual, selected))}>Сопоставить узлы</button>}
      {!!manual.length && <button className="link" onClick={() => setManual([])}>Сбросить ручной выбор</button>}
    </div>
    {!paired ? <p>{forward.has(selected.left) || reverse.has(selected.right)
      ? 'Хотя бы один из узлов уже входит в другую пару. При сопоставлении тренажёр заменит прежние связи.'
      : 'Выбранные узлы пока без пары. Сопоставь их, чтобы сравнить показатели.'}</p>
      : <>
        {current.moved !== false && <p>{current.moved ? 'Положение изменилось.' : 'Родители узлов не сопоставлены.'}
          {' '}В плане 1 — {position(current.a, left.nodes)}, в плане 2 — {position(current.b!, right.nodes)}.</p>}
        {current.differences!.length ? <ChangeTable rows={current.differences!}/> : <p>Поля узлов совпадают.</p>}
      </>}
  </section>
}
