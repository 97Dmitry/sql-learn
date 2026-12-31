import {useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {ArrowLeft, ChevronLeft, ChevronRight, Database, FileCode2, LoaderCircle, Network, RefreshCw, Square, Table2} from 'lucide-react'
import {message} from '../../../shared/api'
import {rowText, searchText} from '../../../shared/lib'
import {shortType, tableName, type Answer, type Table} from '../../../shared/sql'
import {Dialog, Empty, Filter, IconButton} from '../../../shared/ui'
import {loadCatalog, preview, type Catalog, type Page, type Relation, type RowFilter} from '../model/catalog'
import {sqlTables} from '../model/references'
import {Graph} from './Graph'
import {Details, Value} from './Details'
import './diagram.css'

type Props = {
  sql: string; related: Table[]; source: string; editor?: ReactNode; onClose: () => void
  execute: (sql: string) => Promise<(Answer & {source: string}) | undefined>; cancel: () => void
}
type Snapshot = {table: Relation; grid: Page; filter?: RowFilter; index: number; previous: number[]}
const scopes = [['all', 'Вся схема'], ['task', 'Таблицы задания'], ['sql', 'Таблицы текущего SQL']] as const

function Rows({snapshot, select, busy, turn}: {
  snapshot: Snapshot; select: (i: number) => void; busy: boolean; turn: (forward: boolean) => void
}) {
  const {table, grid, index, filter, previous} = snapshot
  const {offset, next} = grid
  const active = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {active.current?.focus()}, [grid])
  return <section className="er-preview">
    <header>
      <h3>{table.id}</h3>
      <span className="sub" role="status">{rowText(grid.rows.length)}{grid.clipped && ' · вывод сокращён'}</span>
      {filter && <code>{filter.columns.map((name, i) =>
        name + (filter.period && i === filter.columns.length-1 ? ' && ' : ' = ') + filter.values[i]).join(' · ')}</code>}
    </header>
    <div className="scroll">
      <table className="results-table er-data" aria-label={table.id}>
        <thead><tr><th scope="col">#</th>{grid.columns.map(c => <th scope="col" key={c.name}>
          {c.name}<span>{shortType(c.type)}</span>
        </th>)}</tr></thead>
        <tbody>
          {grid.rows.map((row, i) => <tr key={i} className={index === i ? 'er-current' : undefined}
            onClick={() => select(i)}>
            <th scope="row"><button tabIndex={index === i ? 0 : -1} ref={index === i ? active : undefined}
              aria-pressed={i === index} aria-label={`Выбрать строку ${offset+i+1}`}
              onKeyDown={e => {
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
                const next = {ArrowUp: i-1, ArrowDown: i+1, Home: 0, End: grid.rows.length-1}[e.key]
                if (next === undefined) return
                e.preventDefault()
                e.currentTarget.closest('tbody')!.rows[next]?.querySelector('button')?.focus()
              }} onFocus={() => select(i)}>{offset+i+1}</button></th>
            {row.map((value, j) => <td key={j} title={value ?? undefined}><Value value={value}/></td>)}
          </tr>)}
        </tbody>
      </table>
      {!grid.rows.length && <Empty icon={Table2} title="Нет доступных строк"/>}
    </div>
    {(previous.length > 0 || next !== undefined) && <nav className="er-pager" aria-label="Страницы таблицы">
      <IconButton icon={ChevronLeft} label="Предыдущая страница" disabled={busy || !previous.length} onClick={() => turn(false)}/>
      <span role="status">{grid.rows.length ? `Строки ${offset+1}–${offset+grid.rows.length}` : 'Нет строк'}</span>
      <IconButton icon={ChevronRight} label="Следующая страница" disabled={busy || next === undefined} onClick={() => turn(true)}/>
    </nav>}
  </section>
}

function Browser({catalog, sql, related, editor, busy, refresh, read}: Pick<Props, 'sql'|'related'|'editor'> & {
  catalog: Catalog; busy: boolean; refresh: () => void
  read: (table: Relation, filter?: RowFilter, offset?: number) => Promise<Page | undefined>
}) {
  const [scope, setScope] = useState<typeof scopes[number][0]>('all')
  const [extra, setExtra] = useState<string[]>([])
  const [query, search] = useState('')
  const [editing, edit] = useState(false)
  const [chosen, choose] = useState<Relation>()
  const [history, setHistory] = useState<Snapshot[]>([])
  const snapshot = history.at(-1)
  const matches = useMemo(() => sqlTables(sql, catalog.tables), [sql, catalog])
  const context = useMemo(() => new Set(related.map(tableName)), [related])
  const tables = useMemo(() => {
    const term = searchText(query.trim())
    const wanted = scope === 'task' ? context : scope === 'sql' ? matches : undefined
    return catalog.tables.filter(t => extra.includes(t.id) || ((!wanted || wanted.has(t.id)) &&
      (!term || searchText(t.id).includes(term) || t.columns.some(c => searchText(c.name).includes(term)))))
  }, [scope, context, matches, extra, query, catalog])
  const links = useMemo(() => {
    const ids = new Set(tables.map(t => t.id))
    return catalog.links.filter(l => ids.has(l.parent) && ids.has(l.child))
  }, [tables, catalog])
  const selected = chosen && tables.includes(chosen) ? chosen : tables.find(t => matches.has(t.id)) ??
    tables.find(t => context.has(t.id)) ?? tables[0]
  const neighbours = selected ? catalog.links.filter(l => !links.includes(l) &&
    (l.child === selected.id || l.parent === selected.id)).map(l => l.child === selected.id ? l.parent : l.child) : []
  const reset = (query: string) => {search(query); setExtra([]); choose(undefined)}
  const go = (id: string) => {
    if (!tables.some(t => t.id === id)) setExtra(prev => [...prev, id])
    choose(catalog.tables.find(t => t.id === id))
  }
  async function show(id: string, filter?: RowFilter) {
    const table = catalog.tables.find(t => t.id === id)!
    const grid = await read(table, filter)
    if (grid) setHistory(old => [...old.slice(-15), {table, grid, filter, index: 0, previous: []}])
  }

  if (snapshot) {
    const {table, grid, index} = snapshot
    const values = grid.rows[index]
    const turn = async (forward: boolean) => {
      const offset = forward ? grid.next : snapshot.previous.at(-1)
      if (offset === undefined) return
      const page = await read(table, snapshot.filter, offset)
      const previous = forward ? [...snapshot.previous, grid.offset] : snapshot.previous.slice(0, -1)
      if (page) setHistory(old => [...old.slice(0,-1), {...snapshot, grid: page, index: 0, previous}])
    }
    return <>
      <div className="er-tools">
        <button className="bare" disabled={busy} onClick={() => {go(table.id); setHistory([])}}><Network size={16}/>К схеме</button>
        {history.length > 1 && <button className="bare" disabled={busy} onClick={() => setHistory(history.slice(0, -1))}>
          <ArrowLeft size={16}/>Назад
        </button>}
        <span className="sub">Выбери строку и перейди по внешнему ключу.</span>
      </div>
      <div className="er-body">
        <Rows snapshot={snapshot} busy={busy} turn={turn}
          select={index => setHistory(prev => [...prev.slice(0,-1), {...snapshot, index}])}/>
        {values && <Details key={table.id + ':' + (grid.offset+index)} catalog={catalog} table={table} busy={busy}
          row={{values, clipped:grid.clipped}} open={show}/>}
      </div>
    </>
  }

  return <>
    <div className="er-tools">
      <div className="er-modes" role="group" aria-label="Область диаграммы">
        {scopes.map(([value, name]) => <button key={value} aria-label={name} aria-pressed={scope === value}
          onClick={() => {setScope(value); reset('')}}>
          {value === 'all' ? name : value === 'task' ? 'Задание' : 'Текущий SQL'}
        </button>)}
      </div>
      <Filter query={query} set={reset} hint="Поиск по схеме" aria-label="Поиск по имени таблицы или столбца"/>
      {editor && <button className="bare er-edit" aria-expanded={editing} onClick={() => edit(!editing)}
        aria-label={editing ? 'Скрыть SQL' : 'Редактировать SQL'}>
        <FileCode2 size={16}/><span>{editing ? 'Скрыть' : 'Редактировать'}</span> SQL
      </button>}
      <IconButton icon={RefreshCw} label="Обновить схему" onClick={refresh} disabled={busy}/>
    </div>
    {editing && <div className="code-area er-editor">{editor}</div>}
    {!selected ? <Empty icon={Database} title={!catalog.tables.length ? 'Нет доступных таблиц' :
      query ? 'Нет совпадений' : scope === 'sql' ? 'В запросе не удалось найти доступные таблицы' : 'Для задания не найдены доступные таблицы'}>
      <button className="link" onClick={() => {setScope('all'); reset('')}}>Показать всю схему</button>
    </Empty> :
      <div className="er-body">
        <Graph tables={tables} links={links} selected={selected} matches={matches} choose={choose}/>
        <Details key={selected.id} catalog={catalog} table={selected} busy={busy}
          open={go} showRows={() => show(selected.id)}
          showNeighbours={neighbours.length ? () => setExtra(prev => [...new Set([...prev, ...neighbours])]) : undefined}/>
      </div>}
  </>
}

export function Diagram({execute, source, cancel, onClose, ...props}: Props) {
  const [loaded, setLoaded] = useState<{value: Catalog; source: string}>()
  const catalog = loaded?.source === source ? loaded.value : undefined
  const [busy, setBusy] = useState(true)
  const [error, fail] = useState('')
  async function request<T,>(load: (run: Props['execute']) => Promise<T>, session?: string) {
    setBusy(true)
    fail('')
    try {
      // Docker reports the PID in the first response. Bind every page and
      // subsequent data preview to that session, without replay on disconnect.
      const value = await load(async sql => {
        const answer = await execute(sql)
        if (!answer) throw new Error('Запрос отменён.')
        if (session && session !== answer.source) throw new Error('Подключение изменилось. Обнови схему.')
        session = answer.source
        return answer
      })
      if (session) return {value, source: session}
    }
    catch (error) {fail(message(error))}
    finally {setBusy(false)}
  }
  async function refresh() {
    setLoaded(undefined)
    setLoaded(await request(loadCatalog))
  }
  useEffect(() => {void refresh()}, [])
  return createPortal(<Dialog title="ER-диаграмма" className="er-diagram" prefix={<Network size={21}/>} onClose={onClose} busy={busy}>
    <div className="er-status">
      <span><Database size={15}/>{source}</span>
      {busy && <><span role="status"><LoaderCircle size={16} className="spin"/>{catalog ? 'Читаем строки…' : 'Загружаем схему…'}</span>
        <button className="bare" onClick={cancel}><Square size={13}/>Остановить</button></>}
      {error && <span role="alert" className="bad-text">{error}</span>}
    </div>
    {catalog ? <Browser {...props} catalog={catalog} busy={busy} refresh={refresh}
      read={async (table, filter, offset) => (await request(run => preview(run, table, filter, offset), source))?.value}/> :
      !busy && <Empty icon={Database} title={loaded ? 'Схема относится к предыдущему сеансу' : 'Не удалось загрузить схему'}>
        <button className="link" onClick={refresh}>{loaded ? 'Обновить схему' : 'Повторить'}</button>
      </Empty>}
  </Dialog>, document.body)
}
