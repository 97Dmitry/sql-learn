import {useMemo, useState} from 'react'
import {AlertCircle, CheckCircle2, Clock3, Database, Download, LoaderCircle, MapPin, Play, Table2} from 'lucide-react'
import {rowText, shortType} from './course'
import type {Answer, Cell, DatabaseStatus, Grid} from './postgres'
import {download} from './profile'
import {CopyButton, Dialog, Empty, IconButton, cx, useApp} from './ui'

export type Run = {
  id: string; code: string; sql: string; partial: boolean; offset: number; answer: Answer; sandbox: boolean
}

// PostgreSQL counts Unicode code points from one. CodeMirror uses UTF-16
// offsets from zero. Include the start of the selection as well.
export function problemFor(run?: Run) {
  const error = run?.answer.error
  if (!run || !error?.position) return
  return {...error, offset: run.offset + Array.from(run.sql).slice(0, error.position - 1).join('').length}
}

function encode(value: Cell, csv: boolean) {
  if (value === null) return '\\N'
  // Spreadsheet applications can execute formulas even inside quoted CSV fields.
  const risky = /^[\s\u0000-\u001f]*[=+\-@＠＝＋－]/.test(value) && !/^-?\d+(\.\d+)?$/.test(value)
  const s = risky ? "'" + value : value
  return csv || /["\t\r\n]/.test(s) || s === '\\N' ? '"' + s.replaceAll('"', '""') + '"' : s
}

function exportText(grid: Grid, csv: boolean) {
  const rows = [grid.columns.map(c => c.name), ...grid.rows]
  return rows.map(r => r.map(v => encode(v, csv)).join(csv ? ',' : '\t')).join('\r\n')
}

function Value({value}: {value: Cell}) {
  if (value === null) return <span className="null-cell">NULL</span>
  if (!value) return <span className="null-cell">''</span>
  return <>{value}</>
}

export function TableView({grid}: {grid: Grid}) {
  const [expanded, inspect] = useState<number>()
  const {columns, rows, count} = grid
  if (!columns.length) return <Empty icon={CheckCircle2} title={grid.command}>
    Изменено строк: {count}
  </Empty>
  return <div className="grid-scroll scroll">
    <table className="results-table" aria-label="Результат запроса">
      <thead><tr><th scope="col">#</th>{columns.map((c, i) =>
        <th key={i} scope="col" title={`${c.name} · ${c.type}`}>{c.name}<span>{shortType(c.type)}</span></th>)}</tr></thead>
      <tbody>
        {rows.map((r, index) => <tr key={index} onDoubleClick={() => inspect(index)}>
          <th scope="row"><button onClick={() => inspect(index)} title="Посмотреть строку целиком"
            aria-label={`Открыть строку ${index + 1}`}>{index + 1}</button></th>
          {r.map((value, i) => <td key={i} title={value ?? 'NULL'}><Value value={value}/></td>)}
        </tr>)}
      </tbody>
    </table>
    {!rows.length && <Empty icon={Table2} title="Ни одной строки">{count ? 'Достигнут предел отображения.' : 'Запрос выполнен. Условия не выбрали данных.'}</Empty>}
    {expanded !== undefined && <Dialog title={`Строка ${expanded + 1}`} onClose={() => inspect(undefined)}>
      <div className="scroll row-detail">
        {columns.map((c, i) => <div key={i}>
          <span><strong>{c.name}</strong> · {c.type}</span>
          <div><code><Value value={rows[expanded][i]}/></code><CopyButton text={rows[expanded][i] ?? 'NULL'}/></div>
        </div>)}
      </div>
    </Dialog>}
  </div>
}

const help: Record<string, string> = {
  '42601': 'Проверь синтаксис около отметки и перед ней: запятые, скобки, кавычки. В режиме чтения запускай по одной команде.',
  '42703': 'Такого столбца не видно на этом уровне запроса. Сверь имя и область видимости псевдонима.',
  '42P01': 'Сверь имя таблицы, её схему и псевдоним. После назначения псевдонима исходное имя может быть скрыто.',
  '42702': 'Это имя встречается в нескольких источниках. Определи, из какого нужен столбец.',
  '42803': 'Что здесь является одной строкой результата? Сопоставь выдачу с ключом группы.',
  '22012': 'Для некоторых входных значений знаменатель равен нулю. Какой смысл у результата в этом случае?',
  '25006': 'Запись запрещена в режиме чтения. Для лабораторной работы открой меню PostgreSQL и выбери песочницу.',
  '42501': 'У sql_student нет прав на это действие. Свои объекты создавай только в sandbox.',
  '25P02': 'Транзакция уже прервана предыдущей ошибкой. Вспомни правило отката или возврата к точке сохранения.',
}

export function ResultTools({grid}: {grid?: Grid}) {
  const text = useMemo(() => grid?.columns.length ? exportText(grid, false) : '', [grid])
  if (!grid?.columns.length) return null
  return <div className="result-tools">
    <CopyButton text={text} label="Скопировать показанные строки с заголовками"/>
    <IconButton icon={Download} size={17} label="Скачать показанные строки CSV"
      onClick={() => download('sql-learn.csv', '\uFEFF' + exportText(grid, true), 'text/csv')}/>
  </div>
}

export function Results({status, run, index, setIndex, stale, locate}: {
  status: DatabaseStatus; run?: Run; index: number; setIndex: (i: number) => void; stale: boolean; locate: (n: number) => void
}) {
  const {panel} = useApp()
  if (status.phase === 'failed') return <Empty icon={Database} title="PostgreSQL недоступен">
    <span>{status.error}</span><button className="link" onClick={() => panel('database')}>Настройки базы</button>
  </Empty>
  if (status.phase === 'loading' || status.phase === 'busy') return <Empty icon={LoaderCircle} title={status.phase === 'loading' ? 'Загружаем PostgreSQL' : 'Выполняем запрос'}/>
  if (!run) return <Empty icon={Play} title="Здесь появится результат">
    Запусти запрос или выделенный фрагмент с помощью Ctrl + Enter.
  </Empty>
  const {grids, elapsed, notices, error} = run.answer
  const grid = grids[index]
  const problem = problemFor(run)
  return <>
    {(stale || run.partial || grids.length > 1 || notices.length > 0 || grid?.clipped) &&
      <div className="result-notes">
        {grids.length > 1 && <select value={index} aria-label="Результат команды" onChange={e => setIndex(+e.target.value)}>
          {grids.map((g, i) => <option key={i} value={i}>{i + 1}. {g.command} · {rowText(g.count)}</option>)}
        </select>}
        {stale && <span>После запуска текст изменён</span>}
        {run.partial && <span>Выделенный фрагмент</span>}
        {grid?.clipped && <span>Вывод сокращён. Экспортируются только показанные данные.</span>}
        {!!notices.length && <details><summary>Сообщения ({notices.length})</summary>
          {notices.map((text, i) => <p key={i}>{text}</p>)}</details>}
      </div>}
    {error ? <div className="sql-error scroll">
      <h3><AlertCircle size={17}/> {error.code ? `SQLSTATE ${error.code}` : 'Ошибка выполнения'}</h3>
      <pre>{error.message}</pre>{error.detail && <p>{error.detail}</p>}{error.hint && <p>{error.hint}</p>}
      {error.code && help[error.code] && <p>{help[error.code]}</p>}
      {problem && !stale && <button className="link" onClick={() => locate(problem.offset)}><MapPin size={14}/>К месту ошибки</button>}
    </div> : grid ? <TableView key={index} grid={grid}/> : <Empty icon={CheckCircle2} title="Готово"/>}
    <footer className="result-foot">
      <span className={cx('dot', error ? 'bad' : 'ok')}/>
      {error ? 'Ошибка' : grid ? `${grid.clipped ? `${grid.rows.length} из ` : ''}${rowText(grid.count)}` : 'Выполнено'}
      <span className="push"><Clock3 size={13}/>{elapsed.toLocaleString('ru-RU')} мс</span>
    </footer>
  </>
}
