import {ChevronRight, Eye, KeyRound, Link2, Network} from 'lucide-react'
import {shortType, type Cell} from '../../../shared/sql'
import {follow, type Catalog, type ForeignKey, type Relation, type RowFilter} from '../model/catalog'

type Row = {values: Cell[]; clipped: boolean}

export function Value({value}: {value: Cell}) {
  if (value === null) return <i aria-label="Значение отсутствует">NULL</i>
  if (!value) return <i aria-label="Пустая строка">''</i>
  return <span aria-label={value === 'NULL' || value === "''" ? 'Текст ' + value : undefined}>{value}</span>
}

function Relations({catalog, table, row, open, busy}: {
  catalog: Catalog; table: Relation; row?: Row; open: (id: string, filter?: RowFilter) => void; busy: boolean
}) {
  function link(fk: ForeignKey, outgoing: boolean) {
    const target = outgoing ? fk.parent : fk.child
    const filter = row && follow(catalog, fk, outgoing, row.values, row.clipped)
    const missing = row && !filter
    const format = (columns: string[]) => columns.map((name, i) =>
      (fk.period && i === columns.length-1 ? 'PERIOD ' : '') + name).join(', ')
    const from = format(outgoing ? fk.columns : fk.references)
    const to = format(outgoing ? fk.references : fk.columns)
    const parents = fk.period ? (fk.required ? '1…N' : '0…N') : (fk.required ? '1' : '0…1')
    const cardinality = outgoing ? parents : (fk.unique ? '0…1' : '0…N')
    return <button key={JSON.stringify([fk.name, target, outgoing])} className="er-link" data-target={target}
      disabled={!!missing || !!row && busy} onClick={() => open(target, filter)}
      title={`${row ? 'Связанные строки' : 'Перейти к таблице'} ${target} по ${fk.name}`}>
      <span><b>{target}</b><ChevronRight size={15}/></span>
      <code>{from} {outgoing ? '→' : '←'} {to}</code>
      <span>{fk.name} <strong>{cardinality}</strong></span>
      <span>{fk.required ? 'Ссылка на родителя обязательна' : 'Родителя может не быть'}</span>
      {!fk.enforced && <span>NOT ENFORCED</span>}
      {!fk.validated && <span>NOT VALID</span>}
      {missing && <span>Ключ содержит NULL или обрезан</span>}
    </button>
  }
  const outgoing = catalog.links.filter(l => l.child === table.id)
  const incoming = catalog.links.filter(l => l.parent === table.id)
  return <>
    {outgoing.length > 0 && <section>
      <h4>{row ? 'К родительским строкам' : 'Ссылается на'}</h4>
      {outgoing.map(fk => link(fk, true))}
    </section>}
    {incoming.length > 0 && <section>
      <h4>{row ? 'К дочерним строкам' : 'На неё ссылаются'}</h4>
      {incoming.map(fk => link(fk, false))}
    </section>}
    {!outgoing.length && !incoming.length && <p className="sub">Нет связей с доступными таблицами.</p>}
    {!row && (outgoing.length + incoming.length > 0) && <p className="er-hint">Стрелка идёт от внешнего ключа к уникальному. Кратность показывает, сколько строк в соседней таблице может соответствовать одной строке здесь. N означает «много».</p>}
  </>
}

type DetailsProps = {
  catalog: Catalog; table: Relation; row?: Row; open: (id: string, filter?: RowFilter) => void
  busy: boolean; showNeighbours?: () => void; showRows?: () => void
}

export function Details({showNeighbours, showRows, ...props}: DetailsProps) {
  const {catalog, table, row, busy} = props
  const refs = new Set(catalog.links.filter(l => l.child === table.id).flatMap(l => l.columns))
  return <aside aria-label={row ? 'Связанные строки' : 'Структура таблицы'} className="er-info scroll">
    <div className="er-info-head">
      <small>{table.schema}</small>
      <h3>{table.name}</h3>
      {!table.readAll && <p className="sub">Видны только доступные столбцы.</p>}
      {!row && <div className="inline wrap">
        <button className="btn soft" disabled={busy} onClick={showRows}><Eye size={16}/>Показать строки</button>
        {showNeighbours && <button className="link" onClick={showNeighbours}><Network size={15}/>Раскрыть соседей</button>}
      </div>}
    </div>
    {!row && table.keys.length > 0 && <section>
      <h4>Первичные и уникальные ключи</h4>
      {table.keys.map(key => <div key={key.name} className="er-key" title={key.name}>
        <KeyRound size={14}/><b>{key.primary ? 'PK' : 'UQ'}</b>
        <code>{key.columns.join(', ')}{key.period && ' WITHOUT OVERLAPS'}</code>
      </div>)}
    </section>}
    <Relations {...props}/>
    <section>
      <h4>{row ? 'Значения полей' : 'Столбцы'} · {table.columns.length}</h4>
      {table.columns.map((column, i) => <div className="er-column" key={column.name}>
        <span>
          {column.key && <KeyRound size={14} className="warn-text" aria-label="Первичный ключ"/>}
          {refs.has(column.name) && <Link2 size={14} className="accent" aria-label="Внешний ключ"/>}
          <code>{column.name}</code>
        </span>
        <span title={column.type}>{shortType(column.type)} · {column.nullable ? 'NULL' : 'NOT NULL'}</span>
        {row && <code><Value value={row.values[i]}/></code>}
      </div>)}
    </section>
  </aside>
}
