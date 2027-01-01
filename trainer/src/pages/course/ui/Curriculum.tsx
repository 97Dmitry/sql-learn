import {useRef, useState} from 'react'
import {ArrowRight, BookOpen, BookPlus, CheckCircle2, ChevronRight, ClipboardList, Download, FlaskConical, ListChecks, Search, Trash2} from 'lucide-react'
import {taskText, useCourse, type Lesson, type Practice} from '../../../entities/course'
import {useDatabase} from '../../../entities/database'
import {credits, passed, removeUnit, score, useProgress, useStore, type Profile} from '../../../entities/profile'
import {Prose} from '../../../features/reading'
import {useReviews} from '../../../features/tutor'
import {message} from '../../../shared/api'
import {download, when, words} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import {cx, IconButton, useFeedback} from '../../../shared/ui'

const count = (p: Practice, profile: Profile) => p.tasks.filter(t => profile.tasks[t.id]?.done).length
function currentReview(p: Practice, profile: Profile) {
  return profile.practices[p.id]?.find(a => p.tasks.every(t => profile.tasks[t.id]?.code === a.answers[t.id]))
}

function LessonRow({lesson, wins}: {lesson: Lesson; wins: Map<string,string>}) {
  const course = useCourse()
  const store = useStore()
  const db = useDatabase()
  const {read, select, navigate, study} = useNavigation()
  const {confirm, notify} = useFeedback()
  const {busy} = useReviews()
  const profile = store.value
  const unit = profile.units?.find(u => u.id === lesson.id)
  const parent = unit?.from && course.practices.find(p => p.id === unit.from)
  async function remove() {
    if (!unit || busy) return
    if (profile.units?.some(u => u.from === unit.id+'.01')) {
      notify('Сначала удали урок для пересдачи этой практики.')
      return
    }
    if (db.state().phase === 'busy') return notify('Дождись, пока запрос выполнится, или останови его.')
    const archived = unit.from && (profile.practices[unit.from]?.findIndex(a => a.at === unit.attemptAt) ?? -1) >= 5
    if (!await confirm({title: `Удалить урок ${unit.id}?`, danger: true, accept: 'Удалить урок',
      text: 'Ты потеряешь материалы и прогресс по этому уроку. Если это пересдача, зачёт за неё перестанет учитываться.' +
        (archived ? ' Исходная попытка не входит в число пяти последних и тоже будет удалена. Сначала сохрани копию профиля.' :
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
    <div className="inline wrap study-links">
      <button className="link" onClick={() => study({view:'map',lesson:lesson.id})}>Навыки урока</button>
      <button className="link" onClick={() => study({view:'prepare',lesson:lesson.id})}>Подготовиться к уроку</button>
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
  const course = useCourse()
  const {select, panel, author, study} = useNavigation()
  const {profile} = useProgress()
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
      <button className="link" onClick={() => study({view:'prepare',module:module.id})}>Подготовиться к модулю</button>
      <div className="inline wrap module-summary">
        <span><BookOpen size={16}/>{module.lessons.length} {words(module.lessons.length, ['урок', 'урока', 'уроков'])}</span>
        <span><ListChecks size={17}/>{tasks.filter(t => profile.tasks[t.id]?.done).length} из {taskText(tasks.length)}</span>
        <button className="link push" onClick={() => panel('search')}><Search size={16}/>Поиск по курсу</button>
      </div>
      {module.goals && <details className="module-goals panel" key={module.id}>
        <summary>Темы модуля и самопроверка</summary>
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
