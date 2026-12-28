import {useMemo, useRef, useState} from 'react'
import {ArrowRight, BookOpen, Bookmark, BookMarked, Check, CheckCircle2, ChevronRight, Circle, ClipboardList, FileText, FlaskConical, GraduationCap, History, LibraryBig, ListChecks, Search, Table2, TextCursorInput, Undo2} from 'lucide-react'
import {clean, taskText, when, words, type Exercise, type Lesson, type Practice} from './course'
import {download, message, passed, score, useProgress, type Profile} from './profile'
import {cx, Dialog, Empty, Filter, IconButton, Meter, useApp} from './ui'
import {BookPlus, Download, Trash2} from 'lucide-react'
import {credits, removeUnit} from './personal'
import {useReviews} from './reviews'
import {Prose} from './Reading'
import {NextStep} from './NextStep'

const count = (p: Practice, profile: Profile) => p.tasks.filter(t => profile.tasks[t.id]?.done).length
function currentReview(p: Practice, profile: Profile) {
  return profile.practices[p.id]?.find(a => p.tasks.every(t => profile.tasks[t.id]?.code === a.answers[t.id]))
}

function LessonRow({lesson, wins}: {lesson: Lesson; wins: Map<string,string>}) {
  const {store, read, select, confirm, notify, reviews, course, navigate, db} = useApp()
  const {busy} = useReviews(reviews)
  const profile = store.value
  const unit = profile.units?.find(u => u.id === lesson.id)
  const parent = unit?.from && course.practices.find(p => p.id === unit.from)
  async function remove() {
    if (!unit || busy) return
    if (profile.units?.some(u => u.from === unit.id+'.01')) {
      notify('У этого урока есть пересдача. Сначала удали связанный урок.')
      return
    }
    if (db.state().phase === 'busy') return notify('Дождись завершения SQL или останови запрос.')
    const archived = unit.from && (profile.practices[unit.from]?.findIndex(a => a.at === unit.attemptAt) ?? -1) >= 5
    if (!await confirm({title: `Удалить урок ${unit.id}?`, danger: true, accept: 'Удалить урок',
      text: 'Будут удалены материалы и прогресс этого урока. Зачёт, полученный через него, больше не будет учитываться.' +
        (archived ? ' Будет удалён и архив исходной попытки: она старше пяти последних. Сначала сохрани копию профиля.' :
          unit.from ? ' Исходная попытка останется в истории.' : '')})) return
    try {
      await store.replace(removeUnit(store.value, unit.id))
      if (!store.value.units?.length) navigate('course', '01')
      notify('Урок удалён.')
    } catch (e) {notify(message(e))}
  }
  const unread = lesson.chapters.find(p => !profile.read[p])
  const n = lesson.chapters.filter(p => profile.read[p]).length
  return <article className="lesson-card panel">
    <div className="lesson-head">
      <span className="badge">{lesson.id}</span><h3>{lesson.title}</h3>
      {unit && <div className="inline push">
        <IconButton label="Скачать урок" icon={Download} size={16} onClick={() => download(`SQL-Learn-${unit.id}.json`,
          JSON.stringify({...unit.content, tasks: unit.content.tasks.map(t => ({...t, targets: []}))}), 'application/json')}/>
        <IconButton label="Удалить урок" icon={Trash2} size={16} onClick={remove} disabled={!!busy}/>
      </div>}
    </div>
    {unit && <div className="inline wrap lesson-origin sub">
      {parent ? <button className="link" onClick={() => select(parent.tasks[0].id, 'check', unit.attemptAt)}>
        Пересдача {unit.from} · исходная оценка {unit.score} / 100</button> :
        unit.kind === 'import' ? 'Импорт из файла' : 'Личный урок'}
      <span>{[unit.model,unit.effort,when(unit.created)].filter(Boolean).join(' · ')}</span>
    </div>}
    <div className="lesson-part">
      <BookOpen size={18}/><b>Лекция</b>
      <span className="sub">{n} / {lesson.chapters.length}</span>
      <button className="link push" onClick={() => read(unread ?? lesson.path)}>
        {!unread ? 'Повторить' : n ? 'Продолжить' : 'Читать'}<ChevronRight size={15}/>
      </button>
    </div>
    {lesson.practices.map(p => {
      const next = p.tasks.find(t => !profile.tasks[t.id]?.done)
      const v = currentReview(p, profile)
      const via = wins.get(p.id)
      return <div key={p.id} className="lesson-part">
        <ClipboardList size={18}/>
        <button className="bare" onClick={() => read(p.path)}>Практика{lesson.practices.length > 1 && ` ${p.id.slice(-2)}`}</button>
        <span className="sub">{count(p, profile)} / {p.tasks.length}</span>
        {via && via !== p.id ?
          <button className="link success-text" onClick={() => select(via+'.01','check')}>Зачёт через {via.split('.')[0]}</button> :
          v ? <button className={cx('link',passed(v.review) ? 'success-text' : 'warn-text')} onClick={() => select(p.tasks[0].id,'check',v.at)}>{score(v.review)} / 100</button> :
          !next && <span className="sub">Без оценки</span>}
        <button className="link push" onClick={() => select((next ?? p.tasks[0]).id, next ? 'task' : 'check')}>
          {next ? 'Решать' : 'Итоги'}<ChevronRight size={15}/>
        </button>
      </div>
    })}
  </article>
}

export function Curriculum({moduleID}: {moduleID: string}) {
  const {course, store, select, panel, author} = useApp()
  const {profile} = useProgress(store)
  const wins = credits(profile)
  const basic = course.data.modules.filter(m => m.id !== 'P')
  const [active, change] = useState(moduleID)
  const module = course.data.modules.find(m => m.id === active) ?? course.data.modules[0]
  const tasks = module.lessons.flatMap(l => l.practices).flatMap(p => p.tasks)
  const body = useRef<HTMLDivElement>(null)
  function go(id: string) {
    change(id)
    body.current?.scrollTo({top: 0})
    document.querySelector('.curriculum')?.scrollTo({top: 0})
  }
  return <main className="page curriculum">
    <aside className="module-nav scroll">
      <div className="section-head inline"><h1>Курс</h1><span>{course.lessons.length} {words(course.lessons.length,['урок','урока','уроков'])}</span></div>
      {course.data.modules.map(m => {
        const done = m.lessons.every(l => l.practices.every(p => wins.has(p.id)))
        return <button key={m.id} onClick={() => go(m.id)} className={cx(active === m.id && 'selected')}>
          <span>{m.id}</span>{m.title}
          {done ? <CheckCircle2 aria-label="Все практики зачтены" size={16} className="success-text"/> : <ChevronRight size={15}/>}
        </button>
      })}
    </aside>
    <div ref={body} className="module-body scroll">
      <select className="module-picker" value={module.id} aria-label="Модуль курса" onChange={e => go(e.target.value)}>
        {course.data.modules.map(m => <option value={m.id} key={m.id}>{m.id} · {m.title}</option>)}
      </select>
      <div className="inline wrap course-actions">
        <div className="kicker">{module.id === 'P' ? 'Личные материалы и пересдачи' : `Модуль ${module.id} из ${basic.length}`}</div>
        <button className="btn soft push" onClick={() => author()}><BookPlus size={17}/>Создать урок</button>
      </div>
      <h2>{module.title}</h2>
      <div className="inline wrap module-summary">
        <span><BookOpen size={16}/>{module.lessons.length} {words(module.lessons.length, ['урок', 'урока', 'уроков'])}</span>
        <span><ListChecks size={17}/>{tasks.filter(t => profile.tasks[t.id]?.done).length} из {taskText(tasks.length)}</span>
        <button className="link push" onClick={() => panel('search')}><Search size={16}/>Поиск по курсу</button>
      </div>
      {module.goals && <details className="module-goals panel" key={module.id}>
        <summary>Цели и критерии перехода</summary>
        <Prose text={module.goals} path={module.path}/>
      </details>}
      {active === '01' && <button className="intro-link" onClick={() => select('warmup')}>
        <FlaskConical size={18}/>Разминка · Выборка товаров<ArrowRight size={16}/>
      </button>}
      {module.lessons.map(l => <LessonRow key={l.id} lesson={l} wins={wins}/>)}
      {+active < basic.length && <button className="btn soft next-module" onClick={() => go(basic[+active].id)}>
        Следующий модуль<ArrowRight size={16}/>
      </button>}
    </div>
  </main>
}

export function Reference() {
  const {course, read, panel, schema} = useApp()
  const [query, set] = useState('')
  const q = query.trim().toLowerCase()
  const cards = course.data.cards.filter(p => course.data.docs[p].toLowerCase().includes(q))
    .sort((a, b) => Number(a.includes('/module-')) - Number(b.includes('/module-')))
  const guides = course.data.guides.filter(p => course.data.docs[p].toLowerCase().includes(q))
  const tables = course.data.tables.filter(t => [t.name, ...t.columns.map(c => c.name)].some(s => s.includes(q)))
  return <main className="page page-scroll">
    <div className="shelf">
      <div className="section-head inline wrap"><h1>Справочник</h1>
        <button className="link push" onClick={() => panel('search')}><Search size={16}/>Искать во всём курсе</button>
      </div>
      <Filter query={query} set={set} hint="Конструкция, сообщение об ошибке, таблица или столбец"/>
      {cards.length > 0 && <>
        <h2>Правила и конструкции</h2>
        <div className="reference-cards">
          {cards.map(p => {
            const title = course.titles.get(p)!.replace(/^Справка: /, '')
            const next = title[0].toUpperCase() + title.slice(1)
            const match = next.match(/^(\d+)\. (.*)$/)
            return <button key={p} className="panel" onClick={() => read(p)}>
              <span>{match?.[1] ?? <BookMarked size={16}/>}</span>{match?.[2] ?? next}<ChevronRight size={15}/>
            </button>
          })}
        </div>
      </>}
      {tables.length > 0 && <>
        <h2>Схема <code>academy</code></h2>
        <div className="table-chips">{tables.map(t => <button key={t.name} onClick={() => schema(t.name)}>
          <Table2 size={15}/>{t.name}</button>)}</div>
      </>}
      {guides.length > 0 && <>
        <h2>Руководства и источники</h2>
        <div className="guides panel">{guides.map(p => <button key={p} onClick={() => read(p)}>
          <FileText size={16}/>{p === 'course/reference-library.md' ? 'Библиотека источников' : course.titles.get(p)}
          <ChevronRight size={16}/></button>)}</div>
      </>}
      {!cards.length && !guides.length && !tables.length && <Empty icon={LibraryBig} title="Ничего не найдено"/>}
    </div>
  </main>
}

function Resume({item}: {item: Exercise}) {
  const {store, select} = useApp()
  const work = store.get(item.task.id)
  const Icon = work.done ? CheckCircle2 : work.code.trim() ? TextCursorInput : Circle
  return <button className="resume" onClick={() => select(item.task.id)}>
    <Icon size={18} className={work.done ? 'success-text' : ''}/>
    <div>
      <span>{item.task.id === 'warmup' ? 'Разминка' : item.task.id} · {item.lesson.title}</span>
      <b>{clean(item.task.text)}</b>
    </div>
    <time>{when(work.updated)}</time>{work.star && <Bookmark size={16} className="accent" fill="currentColor"/>}<ChevronRight size={17}/>
  </button>
}

const progressTabs = [['recent', History, 'Недавние'], ['draft', TextCursorInput, 'В работе'], ['saved', Bookmark, 'Закладки'],
  ['done', Check, 'Выполнено'], ['review', GraduationCap, 'Оценки']] as const
type ProgressTab = typeof progressTabs[number][0]
export function ProgressPage() {
  const {course, store, panel, select} = useApp()
  const {profile} = useProgress(store)
  const [tab, change] = useState<ProgressTab>('recent')
  const [limit, setLimit] = useState(25)
  const done = course.exercises.filter(e => profile.tasks[e.task.id]?.done).length
  const chapters = course.lessons.flatMap(l => l.chapters)
  const wins = credits(profile)
  const roots = course.practices.filter(p => !profile.units?.some(u => u.kind === 'retake' && u.id+'.01' === p.id))
  const completed = roots.filter(p => wins.has(p.id)).length
  const reports = course.practices.flatMap(p => (profile.practices[p.id] ?? []).map(a => ({p, a}))).sort((a, b) => b.a.at - a.a.at)
  const items = Object.entries(profile.tasks).filter(([, w]) => tab === 'saved' ? w.star : tab === 'done' ? w.done :
    tab === 'draft' ? !w.done && !!w.code.trim() : w.updated > 0)
    .sort((a, b) => b[1].updated - a[1].updated).map(([id]) => course.byID.get(id)!)
  const metrics = [
    ['Отмечено заданий', done, course.exercises.length],
    ['Прочитано глав', chapters.filter(c => profile.read[c]).length, chapters.length],
    ['Зачёты Codex', completed, roots.length],
  ] as const
  return <main className="page page-scroll">
    <div className="shelf">
      <div className="section-head inline wrap">
        <h1>Прогресс</h1>
        <button className="link push" onClick={() => panel('reset')}><Undo2 size={16}/>Управление прогрессом</button>
      </div>
      <div className="metrics">
        {metrics.map(([title, n, total]) => <div key={title} className="panel">
          <span>{title}</span>
          <div><b>{n}</b> / {total}</div><Meter done={n} total={total}/>
        </div>)}
      </div>
      <p className="sub">Разминка не входит в счётчик заданий. Зачёты учитываются для текущих версий ответов. Успешная пересдача закрывает исходную практику один раз и сохраняет прежнюю оценку.</p>
      <NextStep profile={profile} wins={wins}/>
      <section className="panel activity">
        <select className="progress-filter" aria-label="Показать задания и оценки" value={tab}
          onChange={e => {change(e.target.value as ProgressTab); setLimit(25)}}>
          {progressTabs.map(([key, , label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <div className="tabs">
          {progressTabs.map(([key, Icon, label]) => <button key={key} aria-pressed={tab === key} onClick={() => {change(key); setLimit(25)}}>
            <Icon size={16}/>{label}
          </button>)}
        </div>
        {tab === 'review' ? reports.length ? reports.slice(0, limit).map(({p, a}) => {
          const stale = p.tasks.some(t => profile.tasks[t.id]?.code !== a.answers[t.id])
          return <button className="resume" key={`${p.id}-${a.at}`} onClick={() => select(p.tasks[0].id, 'check', a.at)}>
            <GraduationCap size={20}/>
            <div><span>Практика {p.id} · {when(a.at)}{stale && ' · Предыдущая версия'}</span>
              <b>{passed(a.review) ? 'Зачёт' : 'Доработать'} · {score(a.review)} / 100</b></div>
            <ChevronRight size={17}/>
          </button>
        }) : <Empty icon={GraduationCap} title="Оценок ещё нет">Отправь полную практику на разбор во вкладке «Проверка».</Empty> :
          items.length ? items.slice(0, limit).map(item => <Resume key={item.task.id} item={item}/>) :
            <Empty icon={tab === 'saved' ? Bookmark : History} title={tab === 'saved' ? 'Нет закладок' : 'Здесь пока пусто'}>
              <button className="link" onClick={() => select(profile.current)}>Вернуться в тренажёр<ArrowRight size={15}/></button>
            </Empty>}
        {limit < (tab === 'review' ? reports.length : items.length) &&
          <button className="btn soft more-items" onClick={() => setLimit(limit + 25)}>Показать ещё</button>}
      </section>
    </div>
  </main>
}

export function SearchDialog({item, initialTerm}: {item: Exercise; initialTerm: string}) {
  const {course, panel, read, schema, select} = useApp()
  const [query, set] = useState(initialTerm)
  const [index, choose] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const results = useMemo(() => course.find(query), [course, query])
  function open(i: number) {
    const found = results[i]
    if (found?.doc) read(found.doc)
    if (found?.table) schema(found.table)
    if (found?.id) select(found.id)
  }
  return <Dialog className="search-dialog" title="Поиск по курсу" onClose={() => panel(null)}>
    <div className="search-body" onKeyDown={e => {
      if (!results.length || (e.target as HTMLElement).tagName !== 'INPUT') return
      if (e.key === 'Enter') {e.preventDefault(); open(index); return}
      const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (!by) return
      e.preventDefault()
      const next = Math.max(0, Math.min(results.length - 1, index + by))
      choose(next)
      list.current?.children[next]?.scrollIntoView({block: 'nearest'})
    }}>
      <Filter query={query} set={s => {set(s); choose(0); list.current?.scrollTo({top: 0})}} hint="Например, DISTINCT ON или 03.02" focus/>
      <div className="scroll search-list" ref={list}>
        {!query.trim() ? <>
          <div className="kicker">Быстрый доступ</div>
          <button onClick={() => read(item.lesson.path)}><BookOpen size={17}/>{item.lesson.id} · {item.lesson.title}</button>
          <button onClick={() => read(item.practice.path)}><ClipboardList size={17}/>Условия практики</button>
          <button onClick={() => read('course/reference-index.md')}><LibraryBig size={17}/>Указатель конструкций SQL</button>
        </> : results.length ? results.map((entry, i) => {
          const Icon = entry.id ? ClipboardList : entry.doc ? BookOpen : Table2
          return <button key={entry.id || entry.doc || entry.table} className={cx(index === i && 'selected')} onClick={() => open(i)}>
            <Icon size={17}/><div><b>{entry.title}</b><small>{entry.detail}</small></div><ChevronRight size={16}/>
          </button>
        }) : <Empty icon={Search} title="Совпадений нет">Попробуй часть названия или отдельное слово.</Empty>}
      </div>
    </div>
  </Dialog>
}
