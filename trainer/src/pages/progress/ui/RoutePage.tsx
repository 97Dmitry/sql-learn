import {useState} from 'react'
import {ArrowRight, CalendarDays, CheckCircle2, Flag} from 'lucide-react'
import {useCourse} from '../../../entities/course'
import {useProgress, useStore, type LearningGoal} from '../../../entities/profile'
import {buildRoute, type LearningRoute, type RouteStep, type SkillState} from '../../../features/knowledge'
import {searchText} from '../../../shared/lib'
import {useNavigation, type StudyTarget} from '../../../shared/navigation'
import {Meter} from '../../../shared/ui'
import './route.css'

type Context = {target: StudyTarget; states: SkillState[]; now: number}

const types = {project:'Проект', module:'Модуль', skill:'Навык'}
const labels = {
  review:'Повторение', difficulty:'Работа над ошибками', prepare:'Подготовка', practice:'Упражнение',
  control:'Контрольное задание', stage:'Этап проекта', defense:'Защита', resume:'Черновик',
}
const date = new Intl.DateTimeFormat('ru-RU', {dateStyle:'long', timeStyle:'short'})

function GoalPicker({goal}: {goal?: LearningGoal}) {
  const course = useCourse()
  const store = useStore()
  const [kind, pick] = useState<LearningGoal['kind']>(goal?.kind ?? 'project')
  const [id, select] = useState(goal?.id ?? '')
  const [query, search] = useState('')
  const term = searchText(query.trim())
  const options = kind === 'project' ? course.data.projects : kind === 'module' ? course.data.modules :
    course.skills.filter(skill => searchText([skill.id,skill.title,skill.description,...skill.tasks].join(' ')).includes(term))
  const value = options.find(item => item.id === id)?.id ?? options[0]?.id ?? ''
  const save = (next?: LearningGoal) => store.change({learning:{...store.value.learning, goal:next}})
  return <form className="panel route-picker" onSubmit={event => {
    event.preventDefault()
    if (value) save({kind,id:value})
  }}>
    <label>Тип цели
      <select aria-label="Тип цели" value={kind} onChange={event => {
        pick(event.target.value as LearningGoal['kind'])
        select('')
        search('')
      }}>
        {Object.entries(types).map(([key,title]) => <option key={key} value={key}>{title}</option>)}
      </select>
    </label>
    {kind === 'skill' && <label>Найти навык
      <input type="search" value={query} onChange={event => search(event.target.value)} placeholder="Тема или номер"/>
    </label>}
    <label className="route-choice">Цель обучения
      <select aria-label="Цель обучения" value={value} disabled={!options.length} onChange={e => select(e.target.value)}>
        {!options.length && <option value="">Темы не найдены</option>}
        {options.map(item => <option key={item.id} value={item.id}>
          {kind !== 'project' && item.id + ' · '}{item.title}
        </option>)}
      </select>
    </label>
    <button className="btn primary" disabled={!value || (goal?.kind === kind && value === goal.id)}>
      <Flag size={16}/>Выбрать цель
    </button>
    {goal && <button className="link" type="button" onClick={() => save()}>Убрать цель</button>}
  </form>
}

export function RouteAction({step, resume = false}: {step: RouteStep; resume?: boolean}) {
  const {study, select} = useNavigation()
  const label = step.kind === 'defense' ? 'К защите' : step.project ?
    resume ? 'К проекту' : 'К этапу' : resume ? 'Продолжить задание' : 'Открыть задание'
  return <button className={resume ? 'btn soft' : 'link'} onClick={() => {
    if (step.project) study({view:'projects',project:step.project,stage:step.stage})
    else if (step.task) select(step.task)
  }}>{label}<ArrowRight size={15}/></button>
}

function GoalSummary({route}: {route: LearningRoute}) {
  const {study, navigate} = useNavigation()
  const {goal, resume, complete, total, finished} = route
  return <section className="panel route-summary" data-goal={goal.id} data-type={goal.kind}>
    <div>
      <span className="kicker">{types[goal.kind]}</span>
      <h2 aria-live="polite">{route.title}</h2>
      <p>{goal.kind === 'project' ? 'Завершено этапов' : 'Подтверждено навыков'} · {finished} из {total}</p>
      <Meter done={finished} total={total}/>
      {complete && <strong className="inline success-text"><CheckCircle2 size={16}/>Цель достигнута</strong>}
      {goal.kind === 'project' ?
        <p>Для завершения проекта нужна защита. Зачёты за практики учитываются отдельно.</p> :
        <p>Чтобы подтвердить навык, отметь самостоятельное решение и проверь его по всем условиям задания.</p>}
      {goal.kind === 'skill' && <button className="link" onClick={() => study({view:'map',skill:goal.id})}>О навыке</button>}
      {goal.kind === 'module' && <button className="link" onClick={() => navigate('course',goal.id)}>К модулю</button>}
      {goal.kind === 'project' && complete && <button className="link" onClick={() =>
        study({view:'projects',project:goal.id,stage:'defense'})}>Посмотреть защиту</button>}
    </div>
    {resume && <div className="route-resume">
      <span className="kicker">{labels[resume.kind]}</span>
      <h3>{resume.title}</h3>
      <p>{resume.reason}</p>
      <RouteAction step={resume} resume/>
    </div>}
  </section>
}

function StepList({steps, now, upcoming = false}: {steps: RouteStep[]; now: number; upcoming?: boolean}) {
  const {study, read, train} = useNavigation()
  const [limit, setLimit] = useState(8)
  const title = upcoming ? 'Предстоящие повторения' : 'Шаги к цели'
  return <section className={'panel route-steps ' + (upcoming ? 'route-upcoming' : 'route-now')}>
    <h3>{title} · {steps.length}</h3>
    <ol>
      {steps.slice(0,limit).map(step => {
        const {state,task,due,stage} = step
        const skill = state?.skill
        const label = labels[step.kind]
        return <li key={skill?.id ?? stage} data-kind={step.kind} data-skill={skill?.id} data-stage={stage}>
          <div className="inline wrap sub">
            <span>{label}{task && ' · ' + (task === 'warmup' ? 'Разминка' : task)}</span>
            {due !== undefined && <time dateTime={new Date(due).toISOString()} className={due<=now ? 'warn-text' : ''}>
              <CalendarDays size={14}/>{due<=now ? 'Пора повторить' : 'Повторить'} · {date.format(due)}
            </time>}
          </div>
          <h4>{step.title}</h4>
          <p>{step.reason}</p>
          <div className="inline wrap">
            <RouteAction step={step}/>
            {skill && task && <>
              <button className="link" onClick={() => read(skill.chapter)}>Повторить теорию</button>
              <button className="link" onClick={() => study({view:'history',skill:skill.id})}>История навыка</button>
              <button className="link" onClick={() => train({title:label,items:[{task,reason:step.reason,topics:[skill.title]}]})}>
                Решить отдельно
              </button>
            </>}
          </div>
        </li>
      })}
    </ol>
    {limit < steps.length && <div className="actions">
      <button className="btn soft" onClick={() => setLimit(limit + 8)}>Показать ещё</button>
      <button className="link" onClick={() => setLimit(steps.length)}>Показать все шаги</button>
    </div>}
  </section>
}

export function RoutePage({ctx}: {ctx: Context}) {
  const course = useCourse()
  const {profile} = useProgress()
  const route = buildRoute(course, profile, ctx.states, ctx.now)
  const key = route && route.goal.kind + '/' + route.goal.id
  return <div className="route-page">
    <p className="sub">Выбери проект, модуль или навык. Тренажёр учтёт твои попытки и сроки повторения. При смене цели черновики и история сохранятся.</p>
    <GoalPicker key={key} goal={route?.goal}/>
    {route && <>
      <GoalSummary route={route}/>
      {!!route.steps.length && <StepList key={key} steps={route.steps} now={ctx.now}/>}
      {!!route.upcoming.length && <StepList key={'next/' + key} steps={route.upcoming} now={ctx.now} upcoming/>}
    </>}
  </div>
}
