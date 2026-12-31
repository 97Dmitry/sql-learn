import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {Binary, Braces, CalendarDays, ChevronDown, ChevronRight, Eye, Hash, KeyRound, Link2, Network, Plus, Table2, ToggleLeft, Type} from 'lucide-react'
import {useCourse, type Exercise} from '../../../entities/course'
import {useDatabase, useDatabaseStatus} from '../../../entities/database'
import {ResultTools, TableView} from '../../../features/results'
import {rowText, words} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import {identifier, shortType, tableName, type Column, type Grid, type Table} from '../../../shared/sql'
import {cx, Dialog, Empty, Filter, IconButton, useFeedback} from '../../../shared/ui'

function Kind({column: c}: {column: Column}) {
  const Icon = c.key ? KeyRound : c.ref ? Link2 : /int|numeric|real|double/.test(c.type) ? Hash :
    /time|date/.test(c.type) ? CalendarDays : c.type === 'boolean' ? ToggleLeft : /json|\[\]/.test(c.type) ? Braces :
      c.type === 'bytea' ? Binary : Type
  return <Icon className={cx(c.key ? 'pk' : c.ref ? 'fk' : 'dtype')} size={15}/>
}

function DataPreview({table, grid, close}: {table: Table; grid: Grid; close: () => void}) {
  const [query, set] = useState('')
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    if (!term) return grid
    const rows = grid.rows.filter(row => row.some(value => (value ?? 'NULL').toLowerCase().includes(term)))
    return {...grid, rows, count: rows.length}
  }, [grid, query])
  return <Dialog className="data-preview" title={tableName(table)} prefix={<Table2 size={18}/>} onClose={close}>
    <div className="data-toolbar">
      <Filter query={query} set={set} hint="Найти значение в строках" focus/>
      <span className="sub">{rowText(filtered.count)} из {grid.count}</span>
      <ResultTools grid={filtered}/>
    </div>
    <TableView key={query} grid={filtered}/>
    <div className="result-foot">Строки упорядочены по первичному ключу. Нажми на номер строки, чтобы увидеть все значения.</div>
  </Dialog>
}

export function Relation({table, insert, compact = false, open, toggle, onReference}: {
  table: Table; insert: (s: string) => void; compact?: boolean; open: boolean; toggle: () => void
  onReference: (table: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [data, setData] = useState<Grid>()
  const course = useCourse()
  const db = useDatabase()
  const {notify} = useFeedback()
  const {count, columns, name} = table
  const preview = compact && !expanded
  const shown = preview && name === 'products'
    ? columns.filter(c => ['product_id', 'product_name', 'price', 'rating'].includes(c.name))
    : preview ? columns.slice(0, 4) : columns
  const hidden = columns.length - shown.length
  const full = tableName(table)
  // Only the published academy tables have a trusted definition. A user's
  // sandbox view could call arbitrary functions when read.
  const canPreview = course.data.tables.includes(table) && !table.schema && columns.some(c => c.key)
  async function inspect() {
    if (!canPreview) return
    if (db.state().phase !== 'ready') return notify('Дождись, пока PostgreSQL будет готов к работе.')
    const list = (cols: Column[]) => cols.map(c => identifier(c.name)).join(', ')
    const result = await db.run(`SELECT ${list(columns)} FROM academy.${identifier(name)}
      ORDER BY ${list(columns.filter(c => c.key))} LIMIT 500`)
    if (result.error || !result.grids.length) return notify(result.error?.message ?? 'Не удалось получить строки таблицы.')
    setData(result.grids[0])
  }
  return <section className={cx('relation', compact && 'mini')} data-relation={name}>
    <div className="relation-head">
      <button onClick={toggle} aria-expanded={open} title={full}><Table2 size={17}/>
        <strong>{table.schema && `${table.schema}.`}{name}</strong>
        {count !== null && <span>{rowText(count)}</span>}
        <ChevronDown className={cx('twist', !open && 'closed')} size={15}/>
      </button>
      {canPreview && <IconButton icon={Eye} label={`Посмотреть строки ${full}`} size={17} onClick={inspect}/>}
      {!compact && <IconButton icon={Plus} label={`Вставить ${full}`} size={16}
        onClick={() => insert(`${table.schema ?? 'academy'}.${identifier(name)}`)}/>}
    </div>
    {open && <>
      {shown.map(column => <div key={column.name} className="column">
        <button title={`Вставить ${column.name} · ${column.type}${column.nullable ? ' · допускает NULL' : ' · NOT NULL'}${column.key ? ' · первичный ключ' : ''}`}
          aria-label={`Вставить ${column.name}`} onClick={() => insert(identifier(column.name))}>
          <Kind column={column}/><code>{column.name}</code>
          <span>{shortType(column.type)}{!compact && column.nullable && <small>?</small>}</span>
        </button>
        {column.ref && <IconButton icon={ChevronRight} size={14} label={`Связь с ${column.ref}`}
          onClick={() => onReference(column.ref!.split('.')[0])}/>}
      </div>)}
      {compact && columns.length > 4 && <button className="relation-more" onClick={() => setExpanded(!expanded)}>
        <ChevronDown className={cx('twist', expanded && 'up')} size={14}/>
        {expanded ? 'Свернуть' : `Ещё ${hidden} ${words(hidden, ['столбец', 'столбца', 'столбцов'])}`}
      </button>}
    </>}
    {data && <DataPreview table={table} grid={data} close={() => setData(undefined)}/>}
  </section>
}

export function Schema({item, tables, target, insert, openDiagram}: {
  openDiagram: () => void
  item: Exercise; tables: Table[]; target: string; insert: (s: string) => void
}) {
  const course = useCourse()
  const {schema} = useNavigation()
  const {phase} = useDatabaseStatus()
  const [query, set] = useState('')
  const body = useRef<HTMLDivElement>(null)
  const related = course.tables(item.task)
  const [opened, open] = useState(new Set([target || related[0]?.name || 'users']))
  const search = query.trim().toLowerCase()
  const list = [...related, ...tables.filter(t => !related.includes(t))].filter(t =>
    [tableName(t), ...t.columns.map(c => c.name + ' ' + c.type)].some(s => s.toLowerCase().includes(search)))
  useLayoutEffect(() => {
    if (!target) return
    const row = [...body.current!.querySelectorAll<HTMLElement>('[data-relation]')].find(el => el.dataset.relation === target)
    row?.scrollIntoView({block: 'start'})
  }, [target])
  return <div className="schema-view">
    <button className="link" onClick={openDiagram} disabled={phase !== 'ready'}><Network size={16}/>Связи на ER-диаграмме</button>
    <Filter query={query} set={set} hint="Таблица, столбец или тип"/>
    <p className="sub">Нажми на имя столбца, чтобы вставить его в запрос. <Eye size={14}/> строки таблицы, <KeyRound size={12} className="pk"/> первичный ключ, <Link2 size={13} className="fk"/> внешний ключ, <b>?</b> допускает NULL.</p>
    <div ref={body}>
      {list.map(t => <Relation key={tableName(t)} table={t} insert={insert}
        open={opened.has(t.name) || !!search && list.length <= 3}
        toggle={() => {
          const next = new Set(opened)
          if (next.has(t.name)) next.delete(t.name)
          else next.add(t.name)
          open(next)
          if (search && list.length <= 3) set('')
        }} onReference={schema}/>)}
      {!list.length && <Empty icon={Table2} title="Нет таких таблиц или столбцов"/>}
    </div>
  </div>
}
