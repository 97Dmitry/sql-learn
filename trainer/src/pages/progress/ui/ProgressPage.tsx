import {useEffect, useMemo, useState} from 'react'
import {ArrowRight, Bookmark, Check, CheckCircle2, ChevronRight, Circle, GraduationCap, History, TextCursorInput, Undo2} from 'lucide-react'
import {clean, useCourse, type Exercise} from '../../../entities/course'
import {credits, passed, score, useProgress, useStore} from '../../../entities/profile'
import {buildRoute, diagnose, recommendations} from '../../../features/knowledge'
import {StudyPage, StudyTabs} from './StudyPage'
import {when} from '../../../shared/lib'
import {useNavigation, type StudyTarget} from '../../../shared/navigation'
import {Empty, Meter} from '../../../shared/ui'
import {NextStep} from './NextStep'

function Resume({item}: {item: Exercise}) {
  const store = useStore()
  const {select} = useNavigation()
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
export function ProgressPage({target}:{target?:StudyTarget}) {
  const course = useCourse()
  const {panel, select} = useNavigation()
  const {profile} = useProgress()
  const [tab, change] = useState<ProgressTab>('recent')
  const [limit, setLimit] = useState(25)
  const [tick,refresh] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => refresh(n => n+1), 60_000)
    return () => clearInterval(timer)
  },[])
  const now = useMemo(() => Date.now(),[profile,tick])
  const states = useMemo(() => diagnose(course,profile,now),[course,profile,now])
  if (target) return <StudyPage key={JSON.stringify(target)} target={target} states={states} now={now}/>
  const lesson = course.byID.get(profile.current)!.lesson
  const route = buildRoute(course,profile,states,now)
  const next = route ? undefined : recommendations(states,lesson.id,now)[0]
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
      <p className="sub">Тренажёр считает задания без разминки и учитывает зачёты за текущие версии ответов. После успешной пересдачи практика засчитывается один раз. Прежняя оценка остаётся в истории.</p>
      <StudyTabs/>
      <NextStep profile={profile} wins={wins} next={next} route={route}/>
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
        }) : <Empty icon={GraduationCap} title="Оценок ещё нет">На вкладке «Проверка» отправь на разбор все ответы по практике.</Empty> :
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
