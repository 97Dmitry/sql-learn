import {useState} from 'react'
import {ArrowLeft, CalendarDays, ChevronRight, ClipboardList, Flag, Folders, History, Map, NotebookText} from 'lucide-react'
import {clean, useCourse} from '../../../entities/course'
import {useProgress} from '../../../entities/profile'
import {controlWork, daily, preparation, type SkillState, type Suggestion} from '../../../features/knowledge'
import {searchText, when} from '../../../shared/lib'
import {useNavigation, type StudyTarget, type Training} from '../../../shared/navigation'
import {RoutePage} from './RoutePage'
import {ProjectsPage} from './ProjectsPage'
import {StudyHistory} from './StudyHistory'
import './study.css'

const tabs = [
  ['route',Flag,'Маршрут'], ['projects',Folders,'Проекты'],
  ['map',Map,'Карта знаний'], ['prepare',NotebookText,'Подготовка'], ['daily',CalendarDays,'Тренировка на сегодня'],
  ['control',ClipboardList,'Контрольная'], ['history',History,'История навыков'],
] as const
const levels = {new:'Пока нет данных', started:'Есть попытки', difficult:'Есть трудности',
  independent:'Самостоятельное решение', confirmed:'Решение подтверждено'}
const taskTitle = (id:string) => id==='warmup' ? 'Разминка' : id

export function StudyTabs({view}:{view?:StudyTarget['view']}) {
  const {study} = useNavigation()
  return <nav className="study-tabs" aria-label="Занятия">
    {tabs.map(([key,Icon,title]) => <button key={key} aria-pressed={key===view} onClick={() => study({view:key})}>
      <Icon size={16}/>{title}
    </button>)}
  </nav>
}

function Level({state}:{state:SkillState}) {
  return <span className="skill-level" data-level={state.level}>{levels[state.level]}</span>
}

function SkillDetail({state,now}:{state:SkillState; now:number}) {
  const course = useCourse()
  const {profile} = useProgress()
  const {read,study,select,train} = useNavigation()
  const {skill,due} = state
  const lesson = course.lessons.find(l => l.id===skill.lesson)!
  const start = (task:string,title:string) => train({title,items:[{task,topics:[skill.title],reason:skill.description}]})
  const done = skill.tasks.filter(id => profile.tasks[id]?.done).length
  const comparisons = skill.tasks.reduce((n,id) => n+(profile.tasks[id]?.study?.filter(e => e.kind==='comparison').length ?? 0),0)
  return <article className="panel skill-detail" data-skill={skill.id}>
    <div className="inline wrap">
      <span className="kicker">{skill.id}</span><Level state={state}/>
    </div>
    <h2>{skill.title}</h2>
    <p>{skill.description}</p>
    <section>
      {state.level!=='new' && <p>{state.reason}</p>}
      <div className="study-stats">
        <span>Попыток <b>{state.attempts}</b></span>
        <span>Самостоятельных решений <b>{state.independent}</b></span>
        {!!state.total && <span>Совпадений на разных данных <b>{state.matched} из {state.total}</b></span>}
      </div>
      {state.last && <p>Последняя запись · {when(state.last)}</p>}
      {due && <p className={due<=now?'danger-text':'accent'}>Повторить {when(due)}</p>}
      <p className="sub">{profile.read[skill.chapter] ? 'Глава прочитана' : 'Глава не прочитана'} · Отмечено заданий {done} · Сравнений запросов {comparisons}</p>
      <button className="link" onClick={() => study({view:'history',skill:skill.id})}>История навыка<ChevronRight size={15}/></button>
    </section>
    <section>
      <h3>Что нужно знать</h3>
      {!skill.requires.length && !skill.prerequisites && <p>Можно начать с этой темы.</p>}
      {skill.prerequisites && <p>{skill.prerequisites}</p>}
      {skill.requires.map(id => <button key={id} className="link" onClick={() => study({view:'map',skill:id})}>
        {id} · {course.skills.find(s => s.id===id)!.title}
      </button>)}
      <div className="inline wrap">
        <button className="btn soft" onClick={() => read(skill.chapter)}>Прочитать главу</button>
        <button className="link" onClick={() => read(lesson.path)}>Урок {lesson.id} · {lesson.title}</button>
      </div>
    </section>
    <section>
      <h3>Проверь себя</h3>
      <div className="inline wrap">
        <button className="btn primary" onClick={() => start(skill.practice,'Упражнение')}>
          {state.level==='new'?'Начальная проверка':'Потренироваться'}
        </button>
        <button className="btn soft" onClick={() => start(state.control,'Контрольная')}>Контрольное задание</button>
      </div>
      <p className="sub">Упражнение · {taskTitle(skill.practice)}. Контрольное задание · {taskTitle(state.control)}.</p>
      {skill.tasks.map(id => {
        const {task} = course.byID.get(id)!
        return <details key={id} className="study-task">
          <summary><b>{taskTitle(id)}</b> · {clean(task.text)}</summary>
          {task.corrects?.map(parent => <button key={parent} className="link" onClick={() => select(parent,'check')}>
            Пересдача по заданию {parent}
          </button>)}
          {task.trials?.parts.map((p,i) => <div key={i}>
            <p><b>{p.label}</b> · {p.criteria}</p>
            <ul>{p.inputs.map((t,j) => <li key={j}>{t.instruction}</li>)}</ul>
          </div>)}
          <button className="link" onClick={() => select(id)}>К заданию<ChevronRight size={15}/></button>
        </details>
      })}
    </section>
  </article>
}

function Session({items,title}:{items:Suggestion[]; title:string}) {
  const {train,study,read} = useNavigation()
  const plan:Training = {title,items:[]}
  for (const {state,task,reason} of items) {
    const existing = plan.items.find(i => i.task===task)
    if (existing) existing.topics.push(state.skill.title)
    else plan.items.push({task,topics:[state.skill.title],reason})
  }
  return <section className="panel study-session">
    <div className="inline wrap">
      <h2>{title}</h2>
      <span className="sub">Тем {items.length} · Заданий {plan.items.length}
        {items[0] && items[0].kind!=='control' && ' · Около '+items.reduce((n,s) => n+s.minutes,0)+' минут'}</span>
      <button className="btn primary push" disabled={!items.length} onClick={() => train(plan)}>Начать занятие</button>
    </div>
    <p className="sub">Напиши ответы заново. Черновики и оценки за практику сохранятся.</p>
    {!items.length && <p>Выбери темы для контрольной.</p>}
    {items.map(({state:{skill},task,reason}) => <article key={skill.id} data-topic={skill.id}>
      <button className="link" onClick={() => study({view:'map',skill:skill.id})}>{skill.id} · {skill.title}</button>
      <p>{reason}</p>
      <div className="inline wrap sub">
        <span>Задание · {taskTitle(task)}</span>
        <button className="link" onClick={() => read(skill.chapter)}>Повторить теорию</button>
      </div>
    </article>)}
  </section>
}

type Props = {target:StudyTarget; states:SkillState[]; now:number}
function Topics({target,states,now}:Props) {
  const course = useCourse()
  const {profile} = useProgress()
  const {study} = useNavigation()
  const {view} = target
  const preparing = view==='prepare'
  const control = view==='control'
  const initial = states.find(s => s.skill.id===target.skill || s.skill.chapter===target.chapter)
  const current = course.byID.get(profile.current)!
  const modules = course.data.modules
  const lesson = target.lesson ?? (preparing && !target.module ? current.lesson.id : '')
  const [moduleId,setModule] = useState(target.module ?? modules.find(m => m.lessons.some(l => l.id===lesson))?.id ?? '')
  const [lessonId,setLesson] = useState(lesson)
  const [query,search] = useState('')
  const [level,filter] = useState('')
  const [active,focus] = useState(initial?.skill.id)
  const [chosen,choose] = useState<string[]>(target.skill?[target.skill]:[])
  const lessons = modules.find(m => m.id===moduleId)?.lessons ?? course.lessons
  const ids = lessonId ? [lessonId] : lessons.map(l => l.id)
  const gaps = preparing ? preparation(states,ids) : []
  const visible = preparing && gaps.length ? gaps : states.filter(({skill,level:status,due}) =>
    ids.includes(skill.lesson) && (!target.task || skill.tasks.includes(target.task)) &&
    (!level || status===level || (level==='due' && due && due<=now)) &&
    searchText([skill.id,skill.title,skill.description,...skill.tasks].join(' ')).includes(searchText(query.trim())))
  const selected = visible.find(s => s.skill.id===active) ?? visible[0]
  return <>
    {target.task ? <div className="inline wrap study-filters">
      <h2>Навыки задания · {taskTitle(target.task)}</h2>
      <button className="link" onClick={() => study({view:'map'})}>Все навыки</button>
    </div> : <div className="inline wrap study-filters">
      <select aria-label="Модуль" value={moduleId} onChange={e => {setModule(e.target.value); setLesson('')}}>
        {!preparing && <option value="">Все модули</option>}
        {modules.map(m => <option value={m.id} key={m.id}>{m.id} · {m.title}</option>)}
      </select>
      <select aria-label="Урок" value={lessonId} onChange={e => setLesson(e.target.value)}>
        <option value="">{preparing?'Модуль целиком':'Все уроки'}</option>
        {lessons.map(l => <option key={l.id} value={l.id}>{l.id} · {l.title}</option>)}
      </select>
      {!preparing && <>
        <select aria-label="Уровень освоения" value={level} onChange={e => filter(e.target.value)}>
          <option value="">Все уровни</option>
          {Object.entries(levels).map(([key,title]) => <option key={key} value={key}>{title}</option>)}
          <option value="due">Пора повторить</option>
        </select>
        <input type="search" aria-label="Поиск навыка" placeholder="Тема или номер задания" value={query} onChange={e => search(e.target.value)}/>
      </>}
    </div>}
    {preparing && <p className="study-intro">{gaps.length ? 'Сначала повтори эти темы. Для каждой можно открыть главу и решить упражнение.' :
      'Дополнительная подготовка не требуется. Выбери тему занятия.'}</p>}
    {control && <div className="inline wrap study-intro">
      <button className="link" onClick={() => choose([...new Set([...chosen,...visible.map(s => s.skill.id)])])}>Выбрать все видимые темы</button>
      <button className="link" onClick={() => choose([])}>Снять все отметки</button>
    </div>}
    <div className="study-grid">
      <div className="panel study-sidebar">
        <h3>{preparing && gaps.length?'К повторению':'Темы'} · {visible.length}</h3>
        <div className="study-list">
          {visible.map(s => {
            const {skill:{id,title}} = s
            const label = <><b>{id} · {title}</b><Level state={s}/></>
            return control ? <label key={id}><input type="checkbox" value={id} checked={chosen.includes(id)}
              onChange={e => choose(e.target.checked ? [...chosen,id] : chosen.filter(k => k!==id))}/><span>{label}</span></label> :
              <button key={id} aria-pressed={s===selected} onClick={() => focus(id)}>{label}</button>
          })}
        </div>
      </div>
      {control ? <Session title="Контрольная" items={controlWork(states,chosen)}/> :
        selected ? <SkillDetail key={selected.skill.id} state={selected} now={now}/> : <p>По этим условиям тем нет. Измени фильтры.</p>}
    </div>
  </>
}

export function StudyPage(props:Props) {
  const {profile} = useProgress()
  const {navigate} = useNavigation()
  const {target:{view,skill},states,now} = props
  const current = useCourse().byID.get(profile.current)!
  return <main className="page page-scroll">
    <div className="shelf study-page">
      <div className="section-head inline wrap">
        <button className="link" onClick={() => navigate('progress')}><ArrowLeft size={16}/>К прогрессу</button>
        <button className="link push" onClick={() => navigate('work')}>Вернуться к черновику</button>
      </div>
      <h1>{tabs.find(([id]) => id===view)![2]}</h1>
      <StudyTabs view={view}/>
      {view==='route' ? <RoutePage ctx={props}/> : view==='projects' ? <ProjectsPage target={props.target}/> :
        view==='history' ? <StudyHistory skill={skill}/> :
        view==='daily' ? <Session title="План на сегодня" items={daily(states,current.lesson.id,now)}/> : <Topics {...props}/>}
    </div>
  </main>
}
