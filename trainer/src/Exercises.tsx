import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {ArrowLeft, ArrowRight, Binary, BookOpen, Bookmark, Braces, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, Circle, ClipboardList, Database, Eye, FileText, FlaskConical, Hash, KeyRound, Lightbulb, Link2, List, ListChecks, Plus, Table2, TextCursorInput, ToggleLeft, Type} from 'lucide-react'
import {clean, pad, rowText, shortType, tableName, taskText, words, type Column, type Exercise, type Table} from './course'
import {identifier} from './Editor'
import {ChapterList, Prose} from './Reading'
import {ResultTools, TableView} from './Results'
import type {Grid} from './postgres'
import {useProgress, type Work} from './profile'
import {cx, Dialog, Empty, Filter, IconButton, Meter, useApp} from './ui'

export type Left = 'task'|'theory'|'schema'
const tabs = [
  ['task', ClipboardList, 'Задание'], ['theory', BookOpen, 'Теория'], ['schema', Database, 'Схема БД'],
] as const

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
    <div className="result-foot">По первичному ключу · Нажми на номер строки для просмотра всех полей.</div>
  </Dialog>
}

function Relation({table, insert, compact = false, open, toggle, onReference}: {
  table: Table; insert: (s: string) => void; compact?: boolean; open: boolean; toggle: () => void
  onReference: (table: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [data, setData] = useState<Grid>()
  const {course, db, notify} = useApp()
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
    if (db.state().phase !== 'ready') return notify('Дождись готовности PostgreSQL.')
    const list = (cols: Column[]) => cols.map(c => identifier(c.name)).join(', ')
    const result = await db.run(`SELECT ${list(columns)} FROM academy.${identifier(name)}
      ORDER BY ${list(columns.filter(c => c.key))} LIMIT 500`)
    if (result.error || !result.grids.length) return notify(result.error?.message ?? 'Не удалось открыть данные.')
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

function Schema({item, tables, target, insert}: {
  item: Exercise; tables: Table[]; target: string; insert: (s: string) => void
}) {
  const {course, schema} = useApp()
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
    <Filter query={query} set={set} hint="Таблица, поле или тип"/>
    <p className="sub">Нажми на поле для вставки. <Eye size={14}/> данные, <KeyRound size={12} className="pk"/> ключ, <Link2 size={13} className="fk"/> связь, <b>?</b> допускает NULL.</p>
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
      {!list.length && <Empty icon={Table2} title="Нет таких полей или таблиц"/>}
    </div>
  </div>
}

const hints = [
  'Прочитай условие как описание одной выходной строки. Проверь проекцию, границы и порядок при равенстве.',
  'Подпиши тип каждого промежуточного выражения. Что изменится, если заменить одно из значений на NULL?',
  'Нарисуй две строки с одним ключом и одну без пары. Посчитай, сколько строк ожидаешь получить для каждой.',
  'Назови единицу группировки и распиши вклад каждой исходной строки. Отдельно проверь пустой вход.',
  'Что возвращает внутренняя часть при нуле строк, нескольких строках и единственном пропуске?',
  'Назови ключ каждого этапа и условие остановки. Что произойдёт, если путь к одной вершине не уникален?',
  'Раздели состав группы, порядок внутри неё и границы для текущей строки. Проверь ничью.',
  'Сначала опиши множество затронутых ключей. Сравни его с ожидаемым состоянием после повтора и после отмены.',
  'Сформулируй инвариант словами. Подбери два допустимых значения на границе и одно нарушающее правило.',
  'Пронумеруй шаги обеих сессий. В каком месте каждая читает снимок, ждёт или видит результат фиксации?',
  'Сопоставь форму предиката с порядком ключей. Отдельно объясни стоимость поддержки при записи.',
  'Начни разбор с нижнего узла, где прогноз расходится с измерением. Учти число повторов.',
  'Уточни роль выполнения и время жизни состояния. Проверь, что происходит при исключении и повторном вызове.',
  'Сначала установи, какие наблюдения доступны текущей роли. Отдели параметры сессии от параметров экземпляра.',
  'Обозначь точку отказа, допустимую потерю данных и способ проверить результат после восстановления.',
]

export function ExercisePanel({item, tab, setTab, target, tables, insert}: {
  item: Exercise; tab: Left; setTab: (t: Left) => void; target: string; tables: Table[]; insert: (s: string) => void
}) {
  const {course, store, select, read, schema, panel} = useApp()
  const {profile} = useProgress(store)
  const {task, lesson, practice, module} = item
  const work = store.get(task.id)
  const related = course.tables(task)
  const [closed, setClosed] = useState<string[]>(() => matchMedia('(max-width: 800px)').matches ? related.map(t => t.name) : [])
  const warm = task.id === 'warmup'
  const i = course.exercises.indexOf(item)
  const prev = course.exercises[i-1]?.task.id ?? 'warmup'
  const next = course.exercises[i+1]
  const block = task.block.replace(/^Блок [^.]+\. /, '')
  const current = practice.tasks.filter(t => profile.tasks[t.id]?.done).length
  const practical = +module.id >= 8
  const context = practice.intro.split('## Правила сдачи')[0].replace(/^## Контекст\s*/, '').trim()
  return <section className="instruction panel">
    <div className="tabs instruction-tabs">
      {tabs.map(([id, Icon, text]) => <button key={id} onClick={() => setTab(id)} aria-pressed={tab === id}>
        <Icon size={17}/>{text}
      </button>)}
    </div>
    <div className="instruction-body scroll" key={tab}>
      {tab === 'task' && <>
        <div className="task-top">
          <span className="badge">{warm ? <><FlaskConical size={14}/>Разминка</> : `Задание ${task.number} из ${practice.tasks.length}`}</span>
          <IconButton icon={Bookmark} label={work.star ? 'Убрать из закладок' : 'В закладки'} aria-pressed={work.star}
            onClick={() => store.update(task.id, {star: !work.star})} className="star" size={21}/>
        </div>
        <h1>{warm ? 'Выборка товаров' : block}</h1>
        {!!task.targets?.length && <p className="sub">Повторение по заданиям: {task.targets.join(', ')}</p>}
        <Prose text={task.text} path={practice.path} className="statement"/>
        {!warm && <div className="requirements">
          {context && <details><summary><ListChecks size={16}/>Контекст практики<ChevronDown size={15}/></summary>
            <Prose text={context} path={practice.path}/></details>}
          <button className="link" onClick={() => read(practice.path)}><FileText size={16}/>Все условия и критерии<ChevronRight size={15}/></button>
        </div>}
        {related.length > 0 && <>
          <div className="table-caption">{related.length === 1 ? 'Таблица в задании' : 'Связанные таблицы'}</div>
          {related.map(t => <Relation key={t.name} table={t} insert={insert} compact open={!closed.includes(t.name)}
            toggle={() => setClosed(old => old.includes(t.name) ? old.filter(n => n !== t.name) : [...old, t.name])} onReference={schema}/>)}
        </>}
        {practical && <div className="lab-note">
          <FlaskConical size={18}/><div><strong>Лабораторная работа</strong>
            <p>В браузере доступен один сеанс. Для записи включи временную песочницу. Несколько сеансов и административные действия требуют отдельного стенда.</p>
            <button className="link" onClick={() => panel('database')}>Выбрать режим</button>
            <button className="link" onClick={() => read('course/labs/README.md')}>Инструкция</button>
          </div>
        </div>}
        <details className="hint">
          <summary><Lightbulb size={18}/>Подсказка<ChevronDown size={16}/></summary>
          <p>{warm ? 'Сравни цены в текущей выдаче с нижней границей. Как поступить с товаром, который стоит ровно 60?' :
            hints[+module.id - 1] ?? 'Сформулируй правило для одной строки. Найди в уроке граничный случай и проверь своё предположение на маленьком наборе данных.'}</p>
          <button className="link" onClick={() => setTab('theory')}>Материалы урока <ArrowRight size={14}/></button>
        </details>
      </>}
      {tab === 'theory' && <>
        <div className="kicker">Урок {lesson.id}</div><h2>{lesson.title}</h2>
        <p className="sub">Прочитано {lesson.chapters.filter(path => profile.read[path]).length} из {lesson.chapters.length}</p>
        <ChapterList lesson={lesson}/>
        <button className="link" onClick={() => read(practice.path)}><List size={16}/>Все условия практики</button>
      </>}
      {tab === 'schema' && <Schema key={target} item={item} tables={tables} target={target} insert={insert}/>}
    </div>
    <footer className="task-footer">
      {warm ? <span className={cx('sub', work.done && 'success-text')}>
        {work.done && <CheckCircle2 size={16}/>}{work.done ? 'Выполнено' : 'Вводный пример'}
      </span> : <>
        <IconButton icon={ArrowLeft} label="Предыдущее задание" className="outline" onClick={() => select(prev)}/>
        <button className="task-progress" title="Отмечено в практике" onClick={() => panel('tasks')}>
          <ListChecks size={17}/>{current} / {practice.tasks.length}
        </button>
      </>}
      {next && (warm || next.practice === practice) ?
        <button className={cx('btn', warm ? 'primary' : 'soft', 'push')} onClick={() => select(next.task.id)}>
          {warm ? 'К практике' : 'Далее'}<ArrowRight size={17}/>
        </button> :
        <button className="btn soft push" onClick={() => select(task.id, 'check')}>Итоги практики<ArrowRight size={15}/></button>}
    </footer>
  </section>
}

function matches(filter: string, w?: Work) {
  if (filter === 'star') return !!w?.star
  if (filter === 'done') return !!w?.done
  if (filter === 'draft') return w?.code.trim() && !w.done
  if (filter === 'todo') return !w?.done
  return true
}

export function TaskList({item}: {item: Exercise}) {
  const {store, course, panel, select, read} = useApp()
  const {profile} = useProgress(store)
  const [practiceID, setPractice] = useState(item.practice.id)
  const [filter, filterBy] = useState('all')
  const [query, set] = useState('')
  const p = course.practices.find(x => x.id === practiceID)!
  const group = course.byID.get(p.tasks[0].id)!
  const done = p.tasks.filter(t => profile.tasks[t.id]?.done).length
  const filtered = useMemo(() => p.tasks.filter(t =>
    matches(filter, profile.tasks[t.id]) && (t.number.toString() === query || t.text.toLowerCase().includes(query.trim().toLowerCase()))
  ), [p, query, filter, profile.tasks])
  const change = (id: string) => {setPractice(id); filterBy('all'); set('')}
  return <Dialog title="Все задания" className="tasks-modal" onClose={() => panel(null)}>
    <div className="task-filters">
      <select aria-label="Модуль" value={group.module.id}
        onChange={e => change(course.data.modules.find(m => m.id === e.target.value)!.lessons[0].practices[0].id)}>
        {course.data.modules.map(m => <option key={m.id} value={m.id}>{m.id} · {m.title}</option>)}
      </select>
      <select aria-label="Урок и практика" value={p.id} onChange={e => change(e.target.value)}>
        {group.module.lessons.flatMap(l => l.practices.map(a => <option key={a.id} value={a.id}>
          {l.id} · {l.title}{l.practices.length > 1 && ` · Практика ${a.id.slice(-2)}`}
        </option>))}
      </select>
      <Filter query={query} set={set} hint="Номер или текст задания" focus/>
      <select aria-label="Статус задания" value={filter} onChange={e => filterBy(e.target.value)}>
        <option value="all">Все статусы</option>
        <option value="todo">Осталось</option>
        <option value="draft">Черновики</option>
        <option value="done">Выполненные</option>
        <option value="star">С закладкой</option>
      </select>
      <div className="track"><span>{done} из {taskText(p.tasks.length)}</span><Meter total={p.tasks.length} done={done}/>
        <button className="link" onClick={() => read(p.path)}>Условия</button></div>
    </div>
    <div className="scroll task-list">
      {p === course.practices[0] && !query && matches(filter, profile.tasks.warmup) &&
        <button className="task-row" onClick={() => select('warmup')}><FlaskConical size={17}/>Разминка · Выборка товаров</button>}
      {filtered.map((task, i) => {
        const w = profile.tasks[task.id]
        return <div key={task.id}>
          {task.block !== filtered[i-1]?.block && <div className="kicker">{task.block}</div>}
          <button className={cx('task-row', item.task === task && 'selected')} onClick={() => select(task.id)}>
            <span>{pad(task.number)}</span><span>{clean(task.text)}</span>
            {w?.star && <Bookmark size={15} className="accent" fill="currentColor"/>}
            {w?.done ? <Check className="success-text" size={17}/> : w?.code ? <TextCursorInput size={16}/> : <Circle size={13}/>}
          </button>
        </div>
      })}
      {!filtered.length && <Empty icon={List} title="Нет подходящих заданий"/>}
    </div>
  </Dialog>
}
