import {ArrowRight} from 'lucide-react'
import {firstTask, useCourse} from '../../../entities/course'
import {passed, type Profile} from '../../../entities/profile'
import type {LearningRoute, Suggestion} from '../../../features/knowledge'
import {RouteAction} from './RoutePage'
import {useNavigation} from '../../../shared/navigation'

type Action = [string, () => void]

// Derived from saved work only. Never send an answer or unlock an assessment
// merely because the learner opened the progress page.
export function NextStep({profile, wins, next: suggestion, route}: {
  profile: Profile; wins: Map<string, string>; next?:Suggestion; route?:LearningRoute
}) {
  const course = useCourse()
  const {read, select, navigate, author, study, train} = useNavigation()
  const current = course.byID.get(profile.current)!
  const {practice, lesson, task} = current
  const active = practice.id
  const attempt = profile.practices[active]?.[0]
  const check = lesson.chapters.find(p => p.includes('/90-')) ?? lesson.chapters.at(-1)!
  const self: Action = ['Самопроверка', () => read(check)]
  const first = route?.steps[0]
  const card = (heading: string, body: string, ...actions: Action[]) => <section className="panel next-step">
    <div className="inline wrap">
      <span className="kicker">Следующий шаг</span>
      <button className="link push" onClick={() => study({view:'route'})}>{route ? 'К маршруту' : 'Выбрать цель'}<ArrowRight size={15}/></button>
    </div>
    {route && <div className="next-review next-route">
      <h2>{route.title}</h2>
      {route.complete && <p className="success-text">Цель достигнута.</p>}
      {first && <p>{first.title !== route.title && <><b>{first.title}</b> · </>}{first.reason}</p>}
      <div className="inline wrap">
        {route.resume && <RouteAction step={route.resume} resume/>}
        {first && first !== route.resume && (!route.resume?.task || first.task !== route.resume.task) &&
          <RouteAction step={first}/>}
        {route.goal.kind === 'module' && <button className="link" onClick={() => navigate('course',route.goal.id)}>Открыть модуль</button>}
        {route.goal.kind === 'skill' && <button className="link" onClick={() => study({view:'map',skill:route.goal.id})}>О навыке</button>}
        {route.goal.kind === 'project' && route.complete && <button className="link" onClick={() =>
          study({view:'projects',project:route.goal.id,stage:'defense'})}>Посмотреть защиту</button>}
      </div>
    </div>}
    {suggestion && <div className="next-review">
      <h2>{suggestion.state.skill.title}</h2>
      <p>{suggestion.reason}</p>
      <div className="inline wrap">
        <button className="btn soft" onClick={() => train({title:'Повторение',items:[{
          topics:[suggestion.state.skill.title],task:suggestion.task,reason:suggestion.reason,
        }]})}>Начать упражнение<ArrowRight size={15}/></button>
        <button className="link" onClick={() => study({view:'map',skill:suggestion.state.skill.id})}>О навыке</button>
      </div>
    </div>}
    <h2>{heading}</h2><p>{body}</p>
    <div className="inline wrap">{actions.map(([label, action], index) =>
      <button className={index ? 'link' : 'btn soft'} key={label} onClick={action}>{label}{!index && <ArrowRight size={15}/>}</button>
    )}</div>
  </section>
  if (task.id === 'warmup' && !wins.has(active)) {
    return card(`Урок ${lesson.id} · ${lesson.title}`,
      'Прочитай, как запрос формирует строки результата, и выполни первые задания. Тренажёр сохранит черновики автоматически.',
      ['К лекции', () => read(lesson.chapters.find(p => !profile.read[p]) ?? lesson.path)],
      ['К упражнениям', () => select(practice.tasks[0].id)])
  }
  if (wins.has(active)) {
    // Return to the underlying course, even from a retake of a retake.
    let root = active
    for (const unit of [...profile.units ?? []].reverse()) {
      if (unit.id + '.01' === root && unit.from) root = unit.from
    }
    const original = course.byID.get(root + '.01')!
    const core = course.practices.filter(p => !p.id.startsWith('P'))
    const later = core.slice(core.indexOf(original.practice) + 1)
    const next = later.find(p => !wins.has(p.id)) ?? core.find(p => !wins.has(p.id))
    const title = `Практика ${root} зачтена` + (wins.get(root) !== root ? ' через пересдачу' : '')
    if (!next) return card(title, 'Все практики основного курса зачтены. Проверь, сможет ли другой человек по твоему описанию получить те же значения в отчёте.',
      ['К итоговой работе', () => read(core.at(-1)!.path)], self)
    const target = course.byID.get(next.tasks[0].id)!
    const moduleID = original.module.id === 'P' ? target.module.id : original.module.id
    const repeat = target.lesson === original.lesson
    const topic = repeat ? `Практика ${next.id} · закрепление` : `Урок ${target.lesson.id} · ${target.lesson.title}`
    return card(title, topic + '. Посмотри в программе модуля, что стоит повторить.',
      [repeat ? 'К практике' : `К уроку ${target.lesson.id}`, () => repeat ? select(next.tasks[0].id) : read(target.lesson.path)],
      [`К модулю ${moduleID}`, () => navigate('course', moduleID)])
  }
  if (attempt && !passed(attempt.review)) {
    const next = profile.units?.find(u => u.from === active && u.attemptAt === attempt.at)
    const report: Action = ['Разбор попытки', () => select(practice.tasks[0].id, 'check', attempt.at)]
    const issue = attempt.review.items.find(i => i.status !== 'ok' && profile.tasks[i.id]?.code === attempt.answers[i.id])
    const first = attempt.review.blockers[0] || issue?.note || attempt.review.next
    if (next) return card(`Пересдача ${next.id} · ${next.content.title}`, first,
      ['К пересдаче', () => select(firstTask(next.id))], report)
    const revise: Action = issue ? [`Разобрать задание ${course.byID.get(issue.id)!.task.number}`, () => select(issue.id, 'check', attempt.at)] :
      ['К проверке', () => select(task.id, 'check')]
    return card(`Практика ${active} · работа над ошибками`, first, revise,
      ['Подготовить пересдачу', () => author({from: active, attemptAt: attempt.at})], self)
  }
  const pending = practice.tasks.find(t => !profile.tasks[t.id]?.code.trim())
  if (!pending) return card(`Практика ${active} заполнена`,
    'Сравни результаты с условиями заданий. Если все ответы готовы, отправь практику на проверку.',
    ['К проверке', () => select(task.id, 'check')], self)
  const target = profile.tasks[task.id]?.code.trim() && !profile.tasks[task.id]?.done ? task : pending
  const unread = lesson.chapters.find(p => !profile.read[p])
  return card(`Урок ${lesson.id} · ${lesson.title}`, `Практика ${active}. Продолжи с задания ${target.number} или вернись к теории.`,
    [`К заданию ${target.number}`, () => select(target.id)],
    unread ? ['Продолжить чтение', () => read(unread)] : self)
}
