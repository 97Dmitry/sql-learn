import {useMemo, useState} from 'react'
import {ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, CheckCircle2, ChevronDown, ChevronRight, Circle, ClipboardList, Database, FileText, FlaskConical, Lightbulb, List, ListChecks, TextCursorInput} from 'lucide-react'
import {clean, taskText, useCourse, type Exercise} from '../../../entities/course'
import {useProgress, useStore, type Work} from '../../../entities/profile'
import {ChapterList, Prose} from '../../../features/reading'
import {pad, searchText} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import type {Table} from '../../../shared/sql'
import {cx, Dialog, Empty, Filter, IconButton, Meter} from '../../../shared/ui'
import {Relation, Schema} from './Schema'

export type Left = 'task'|'theory'|'schema'
const tabs = [
  ['task', ClipboardList, 'Задание'], ['theory', BookOpen, 'Теория'], ['schema', Database, 'Схема БД'],
] as const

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
  const course = useCourse()
  const store = useStore()
  const {select, read, schema, panel} = useNavigation()
  const {profile} = useProgress()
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
        <h1 tabIndex={-1}>{!warm && <span className="sr-only">Задание {task.id}. </span>}{warm ? 'Выборка товаров' : block}</h1>
        {!!task.targets?.length && <p className="sub">Повторение по заданиям: {task.targets.join(', ')}</p>}
        {practice.blockIntros?.[task.block] && <Prose text={practice.blockIntros[task.block]} path={practice.path}/>}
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

function matches(filter: string, w?: Work, task?: Exercise['task']) {
  if (filter === 'local') return !!(task?.check || task?.parts)
  if (filter === 'star') return !!w?.star
  if (filter === 'done') return !!w?.done
  if (filter === 'draft') return w?.code.trim() && !w.done
  if (filter === 'todo') return !w?.done
  return true
}

export function TaskList({item}: {item: Exercise}) {
  const course = useCourse()
  const {panel, select, read} = useNavigation()
  const {profile} = useProgress()
  const [practiceID, setPractice] = useState(item.practice.id)
  const [filter, filterBy] = useState('all')
  const [query, set] = useState('')
  const p = course.practices.find(x => x.id === practiceID)!
  const group = course.byID.get(p.tasks[0].id)!
  const done = p.tasks.filter(t => profile.tasks[t.id]?.done).length
  const term = searchText(query.trim())
  const filtered = useMemo(() => {
    const number = term.match(/^№?\s*(\d{1,2})$/)
    return p.tasks.filter(t => matches(filter, profile.tasks[t.id], t) && (number ?
      t.number === Number(number[1]) : searchText(t.id) === term || searchText(t.text).includes(term)))
  }, [p, term, filter, profile.tasks])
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
        <option value="local">С локальной сверкой</option>
      </select>
      <div className="track"><span>{done} из {taskText(p.tasks.length)}</span><Meter total={p.tasks.length} done={done}/>
        <button className="link" onClick={() => read(p.path)}>Условия</button></div>
    </div>
    <div className="scroll task-list">
      {p === course.practices[0] && !term && matches(filter, profile.tasks.warmup) &&
        <button className="task-row" aria-current={item.task.id === 'warmup' || undefined}
          onClick={() => select('warmup')}><FlaskConical size={17}/>Разминка · Выборка товаров</button>}
      {filtered.map((task, i) => {
        const w = profile.tasks[task.id]
        return <div key={task.id}>
          {task.block !== filtered[i-1]?.block && <div className="kicker">{task.block}</div>}
          <button className={cx('task-row', item.task === task && 'selected')} aria-current={item.task === task || undefined}
            onClick={() => select(task.id)}>
            <span>{pad(task.number)}</span><span>{clean(task.text)}</span>
            {(task.check || task.parts) && <ListChecks size={16} role="img" aria-label="Есть локальная сверка"/>}
            {w?.star && <Bookmark size={15} role="img" aria-label="С закладкой" className="accent" fill="currentColor"/>}
            {w?.done ? <Check className="success-text" size={17} role="img" aria-label="Выполнено"/> :
              w?.code.trim() ? <TextCursorInput size={16} role="img" aria-label="Черновик"/> : <Circle size={13} role="img" aria-label="Не начато"/>}
          </button>
        </div>
      })}
      {!filtered.length && <Empty icon={List} title="Нет подходящих заданий"/>}
    </div>
  </Dialog>
}
