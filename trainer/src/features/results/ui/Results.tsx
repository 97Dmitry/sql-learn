import {memo, useId, useMemo, useState} from 'react'
import {AlertCircle, CheckCircle2, Clock3, Database, Download, LoaderCircle, MapPin, Play, Table2} from 'lucide-react'
import type {DatabaseStatus} from '../../../entities/database'
import {download, rowText} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import {problemFor, shortType, type Cell, type Grid, type Run} from '../../../shared/sql'
import {CopyButton, Dialog, Empty, IconButton, cx} from '../../../shared/ui'
import {exportText} from '../lib/exportText'

function valueLabel(value: Cell) {
  if (value === null) return 'NULL: значение отсутствует'
  if (value === '') return 'Пустая строка'
  if (value === 'NULL' || value === "''") return `Текст: ${value}`
}

function Value({value}: {value: Cell}) {
  if (!value) return <span className="null-cell">{value === null ? 'NULL' : "''"}</span>
  return <>{value}</>
}

const ResultRow = memo(function ResultRow({row, index, current, select, inspect}: {
  row: Cell[]; index: number; current: boolean; select: (index: number) => void; inspect: (index: number) => void
}) {
  return <tr onDoubleClick={() => inspect(index)}>
    <th scope="row"><button onClick={() => inspect(index)} title="Посмотреть строку целиком"
      tabIndex={current ? 0 : -1} onFocus={() => select(index)}
      onKeyDown={e => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
        const body = e.currentTarget.closest('tbody')!
        const next = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 :
          e.key === 'Home' ? 0 : e.key === 'End' ? body.rows.length - 1 : undefined
        if (next === undefined) return
        e.preventDefault()
        body.rows[next]?.querySelector('button')?.focus()
      }}
      aria-label={`Открыть строку ${index + 1}`}>{index + 1}</button></th>
    {row.map((value, i) => <td key={i} aria-label={valueLabel(value)} title={valueLabel(value) ?? value ?? undefined}>
      <Value value={value}/>
    </td>)}
  </tr>
})

export const TableView = memo(function TableView({grid}: {grid: Grid}) {
  const [expanded, inspect] = useState<number>()
  const [current, select] = useState(0)
  const hint = useId()
  const {columns, rows, count} = grid
  if (!columns.length) return <Empty icon={CheckCircle2} title={grid.command}>
    Изменено строк: {count}
  </Empty>
  return <div className="grid-scroll scroll">
    <span id={hint} className="sr-only">Выбери номер строки стрелками вверх и вниз. Клавиша Home переводит к первой строке, End к последней. Нажми Enter, чтобы открыть строку целиком.</span>
    <table className="results-table" aria-label="Результат запроса" aria-describedby={hint}>
      <thead><tr><th scope="col">#</th>{columns.map((c, i) =>
        <th key={i} scope="col" title={`${c.name} · ${c.type}`}>{c.name}<span>{shortType(c.type)}</span></th>)}</tr></thead>
      <tbody>
        {rows.map((row, index) => <ResultRow key={index} row={row} index={index}
          current={index === Math.min(current, rows.length - 1)} select={select} inspect={inspect}/>)}
      </tbody>
    </table>
    {!rows.length && <Empty icon={Table2} title="Ни одной строки">{count ? 'Лимит вывода исчерпан.' : 'В результате нет данных.'}</Empty>}
    {expanded !== undefined && rows[expanded] && <Dialog title={`Строка ${expanded + 1}`} onClose={() => inspect(undefined)}>
      <div className="scroll row-detail">
        {columns.map((c, i) => <div key={i}>
          <span><strong>{c.name}</strong> · {c.type}</span>
          <div><code aria-label={valueLabel(rows[expanded][i])}><Value value={rows[expanded][i]}/></code><CopyButton text={rows[expanded][i] ?? 'NULL'}/></div>
        </div>)}
      </div>
    </Dialog>}
  </div>
})

const help: Record<string, string> = {
  '42601': 'Проверь запятые, скобки и кавычки в отмеченном месте и перед ним. В режиме чтения запускай по одной команде.',
  '42703': 'В этой части запроса нет столбца с таким именем. Проверь написание имени и место, где ты используешь псевдоним.',
  '42P01': 'Проверь имя таблицы и схему. Если в FROM ты задал таблице псевдоним, обращайся к ней по этому псевдониму.',
  '42702': 'У нескольких столбцов одно имя. Уточни, из какой таблицы взять значение.',
  '42803': 'Проверь группировку и вызовы агрегатных функций. Каждое выражение в списке SELECT должно давать одно значение для всей группы.',
  '22012': 'Делитель равен нулю. Какой результат в этом случае требует условие задания?',
  '25006': 'В транзакции только для чтения нельзя менять данные. Для опытов с записью в браузере включи песочницу в настройках базы.',
  '42501': 'У текущей роли нет прав на это действие. Свои объекты создавай в схеме sandbox.',
  '25P02': 'Найди первую ошибку в этой транзакции. Чтобы продолжить работу, откати транзакцию или вернись к точке сохранения, созданной до ошибки.',
}

export function ResultTools({grid}: {grid?: Grid}) {
  const text = useMemo(() => grid?.columns.length ? exportText(grid, false) : '', [grid])
  if (!grid?.columns.length) return null
  return <div className="result-tools">
    <CopyButton text={text} label="Скопировать показанные строки с заголовками"/>
    <IconButton icon={Download} size={17} label="Скачать показанные строки в формате CSV"
      onClick={() => download('sql-learn.csv', '\uFEFF' + exportText(grid, true), 'text/csv')}/>
  </div>
}

export function Results({status, run, index, setIndex, stale, locate, steps, plan}: {
  plan?: () => void
  steps?: () => void
  status: DatabaseStatus; run?: Run; index: number; setIndex: (i: number) => void; stale: boolean; locate: (n: number) => void
}) {
  const {panel} = useNavigation()
  if (status.phase === 'failed') return <Empty icon={Database} title="PostgreSQL недоступен">
    <span role="alert">{status.error}</span><button className="link" onClick={() => panel('database')}>Настройки базы</button>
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
          {grids.map((g, i) => <option key={i} value={i}>{g.number}. {g.command} · {rowText(g.count)}</option>)}
        </select>}
        {stale && <span>После запуска текст изменён</span>}
        {run.partial && <span>Выделенный фрагмент</span>}
        {grid?.clipped && <span>Вывод сокращён. В файл попадут только показанные данные.</span>}
        {!!notices.length && <details><summary>Сообщения ({notices.length})</summary>
          {notices.map((text, i) => <p key={i}>{text}</p>)}</details>}
      </div>}
    {error ? <div className="sql-error scroll" role="alert">
      <h3><AlertCircle size={17}/> {error.code ? `SQLSTATE ${error.code}` : 'Ошибка выполнения'}</h3>
      <pre>{error.message}</pre>{error.detail && <p>{error.detail}</p>}{error.hint && <p>{error.hint}</p>}
      {error.code && help[error.code] && <p>{help[error.code]}</p>}
      {problem && !stale && <button className="link" onClick={() => locate(problem.offset)}><MapPin size={14}/>К месту ошибки</button>}
    </div> : grid ? <TableView key={index} grid={grid}/> : <Empty icon={CheckCircle2} title="Готово"/>}
    <footer className="result-foot" role={error ? undefined : 'status'}>
      <span className={cx('dot', error ? 'bad' : 'ok')}/>
      {error ? 'Ошибка' : grid ? `${grid.clipped ? `${grid.rows.length} из ` : ''}${rowText(grid.count)}` : 'Выполнено'}
      {plan && grid?.columns[0]?.name==='QUERY PLAN' && <button className="link open-result-steps" onClick={plan}>Разобрать план</button>}
      {steps && <button className="link open-result-steps" onClick={steps} title="Разобрать текущий текст в редакторе">К шагам</button>}
      <span className="push"><Clock3 size={13}/>{elapsed.toLocaleString('ru-RU')} мс</span>
    </footer>
  </>
}
