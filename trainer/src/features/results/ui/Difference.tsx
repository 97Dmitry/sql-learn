import {memo, useMemo, useRef, useState, type ReactNode} from 'react'
import {ArrowDownToLine, CheckCircle2, CircleAlert, KeyRound} from 'lucide-react'
import {rowText} from '../../../shared/lib'
import type {Cell, Grid} from '../../../shared/sql'
import {compareGrids, type RowChange} from '../model/difference'
import './difference.css'

type Props = {left: Grid; right: Grid}

const reasons = {
  'no-table': 'Выбери две команды, которые вернули таблицы.',
  incomplete: 'Тренажёр показал только часть данных. Для сравнения нужны все строки и значения целиком.',
  width: 'Запросы возвращают разное число столбцов. Проверь список столбцов в каждом запросе.',
  types: 'Типы столбцов с одинаковым порядковым номером различаются. Для сравнения приведи значения в этих столбцах к одному типу.',
}

// Quote SQL text so NULL, 'NULL', an empty string and spaces remain distinct.
function show(value: Cell) {
  if (value === null) return 'NULL'
  return "'" + value.replaceAll("'", "''") + "'"
}

function describe(grid: Grid, row: number, keys?: number[]) {
  const field = (i: number) => grid.columns[i].name + '=' + show(grid.rows[row][i])
  return (keys?.length ? keys.map(field) : grid.columns.map((_, i) => field(i))).join(' · ')
}

function column(grid: Grid, i: number) {
  const c = grid.columns[i]
  return c ? c.name + ' · ' + c.type : 'Нет столбца'
}

function positions(indexes: number[]) {
  return indexes.length ? '№ ' + indexes.map(i => i + 1).join(', ') : '—'
}

function Change({item, left, right, keys}: Props & {item: RowChange; keys: number[]}) {
  const {left: a, right: b, fields, ambiguous} = item
  const delta = b.length - a.length
  const label = fields.length ? 'Изменено' : delta > 0 ? 'Добавлено ' + delta :
    delta < 0 ? 'Убрано ' + -delta : 'Совпало'
  return <div className="difference-entry" tabIndex={-1} data-change={delta || fields.length ? '' : undefined}>
    <div className="difference-meta">
      <strong className={delta > 0 ? 'success-text' : delta < 0 ? 'bad-text' : 'accent'}>{label}</strong>
      {ambiguous && <span className="warn-text">Повтор ключа</span>}
      <span>Вариант 1 · {positions(a)}{a.length > 1 && ' (×' + a.length + ')'}</span>
      <span>Вариант 2 · {positions(b)}{b.length > 1 && ' (×' + b.length + ')'}</span>
    </div>
    <code>{fields.length ? describe(left, a[0], keys) : a.length ? describe(left, a[0]) : describe(right, b[0])}</code>
    {fields.map(i => <div key={i} className="difference-field">
      <code>{i + 1}. {left.columns[i].name}</code>
      <code>1 · {show(left.rows[a[0]][i])}</code>
      <code>2 · {show(right.rows[b[0]][i])}</code>
    </div>)}
  </div>
}

function List<T>({items, render}: {items: T[]; render: (item: T, index: number) => ReactNode}) {
  const [limit, setLimit] = useState(25)
  return <>
    {items.slice(0, limit).map(render)}
    {items.length > limit && <button className="link" onClick={() => setLimit(limit + 25)}>
      Показать ещё {Math.min(25, items.length - limit)} из {items.length - limit}
    </button>}
  </>
}

function Comparison({left, right}: Props) {
  const [keys, setKeys] = useState<number[]>([])
  const root = useRef<HTMLDivElement>(null)
  const {columns, reason, rows} = useMemo(() => compareGrids(left, right, keys), [left, right, keys])
  const different = rows && (rows.removed || rows.added || rows.edited)
  const equal = rows && !columns.length && !different && !rows.moved.length
  const title = reason ? 'Нельзя сравнить строки' : equal ? 'Результаты совпадают' :
    columns.length ? 'Столбцы различаются' : different ? 'Строки различаются' : 'Различается только порядок'
  const first = () => {
    const target = root.current?.querySelector<HTMLElement>('[data-change]')
    target?.focus({preventScroll: true})
    target?.scrollIntoView({block: 'nearest'})
  }
  return <div className="difference scroll" ref={root} role="region" aria-label="Различия результатов" tabIndex={0}>
    <div className="difference-bar">
      <strong className="difference-status" role="status">
        {equal ? <CheckCircle2 size={17} className="success-text"/> : <CircleAlert size={17} className="warn-text"/>}
        {title}
      </strong>
      <span>Вариант 1 · {rowText(left.count)}</span><span>Вариант 2 · {rowText(right.count)}</span>
      {!equal && (rows || !!columns.length) && <button className="link" onClick={first}>
        <ArrowDownToLine size={15}/>К первому различию
      </button>}
    </div>
    {reason && <p className="warn-text">{reasons[reason]}</p>}
    {rows && <>
      {!!different && <p>Изменения во втором варианте<br/>
        Добавлено {rows.added} · Убрано {rows.removed}{keys.length > 0 && ' · Изменено ' + rows.edited}</p>}
      {!equal && <p>{!rows.matched && different ? 'У результатов нет общих строк. Сравнить порядок нельзя.' :
        rows.moved.length ? 'Порядок сопоставленных строк различается.' : 'Порядок сопоставленных строк совпадает.'}</p>}
      <details className="difference-keys">
        <summary><KeyRound size={14}/>Ключ сравнения{keys.length ? ' · ' + keys.map(i => left.columns[i].name).join(', ') : ''}</summary>
        <p>По умолчанию тренажёр сравнивает строки целиком. Чтобы увидеть, какие значения изменились, выбери столбцы ключа. По ним тренажёр сопоставит строки двух результатов. Два NULL при сравнении считаются совпадением.</p>
        <div className="inline wrap">
          {left.columns.map((c, i) => <label key={i}>
            <input type="checkbox" checked={keys.includes(i)} onChange={e =>
              setKeys(e.target.checked ? [...keys, i] : keys.filter(k => k !== i))}/>
            {i + 1}. {c.name}{right.columns[i].name !== c.name && ' / ' + right.columns[i].name}
          </label>)}
          {keys.length > 0 && <button className="link" onClick={() => setKeys([])}>Без ключа</button>}
        </div>
      </details>
      {rows.ambiguous > 0 && <p className="warn-text">У нескольких строк одинаковый ключ. Однозначно сопоставить их по ключу нельзя, поэтому тренажёр сравнивает эти строки целиком и учитывает повторы.</p>}
    </>}
    {!!columns.length && <section>
      <h3>Различия в названиях и типах столбцов</h3>
      <List items={columns} render={i => <div className="difference-entry difference-field" key={i} tabIndex={-1} data-change="">
        <b>Столбец {i + 1}</b><code>1 · {column(left, i)}</code><code>2 · {column(right, i)}</code>
      </div>}/>
    </section>}
    {rows && rows.changes.length > 0 && <section>
      <h3>{different ? 'Различия в строках' : 'Строки с повторяющимся ключом'}</h3>
      <List items={rows.changes} render={(item, i) =>
        <Change key={i} item={item} left={left} right={right} keys={keys}/>}/>
    </section>}
    {rows && rows.moved.length > 0 && <section>
      <h3>Порядок сопоставленных строк</h3>
      <List items={rows.moved} render={({left: a, right: b}) =>
        <div className="difference-entry" tabIndex={-1} data-change="" key={a}>
          <div className="difference-meta">Вариант 1 · строка {a + 1} → Вариант 2 · строка {b + 1}</div>
          <code>{describe(left, a)}</code>
        </div>}/>
    </section>}
  </div>
}

// New column layouts invalidate positional keys. Edits outside the comparison
// leave the selected keys and the computed report intact.
export const Difference = memo(function Difference(props: Props) {
  return <Comparison key={JSON.stringify([props.left.columns, props.right.columns])} {...props}/>
})
