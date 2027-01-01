import {useState} from 'react'
import {ArrowRight, Check, CheckCheck, CheckCircle2, Circle, CircleAlert, CloudUpload, History, LoaderCircle, RotateCcw, Square, Undo2} from 'lucide-react'
import {discrepancy, firstTask, taskText, useCourse, type Exercise} from '../../../entities/course'
import {useDatabase, useDatabaseStatus} from '../../../entities/database'
import {credits, passed, score, useProgress, useStore, type Assessment, type Verdict, type Version} from '../../../entities/profile'
import {Rating} from '../../../features/knowledge'
import {SQLText} from '../../../features/reading'
import {choice, outputFor, TutorAccess, useReviews, useTutor} from '../../../features/tutor'
import {bytes, when} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import type {Fragment, Run} from '../../../shared/sql'
import {CopyButton, Empty, cx, useFeedback} from '../../../shared/ui'
import {Trials} from './Trials'
import type {WorkspaceRun} from '../model/useQuery'

const names = {ok: 'Верно', revise: 'Доработать', unclear: 'Нужны данные'}
const rubric = ['Правильность решения', 'Требования к результату', 'Пограничные случаи', 'Качество SQL и описания опыта', 'Обоснование и работа с документацией']
const limits = [45, 20, 15, 10, 10]
const actions: Record<Version['kind'], string> = {
  run: 'Запуск', save: 'Сохранено вручную', error: 'Ошибка', restore: 'До восстановления', reset: 'До сброса',
  review: 'Проверка Codex', match: 'Результат совпал', mismatch: 'Нужно доработать',
}

function Report({value: v}: {value: Verdict}) {
  const {select} = useNavigation()
  const full = v.scores.length > 0
  const ok = full ? passed(v) : v.items[0].status === 'ok'
  return <div className="report">
    <h3 className={ok ? 'success-text' : 'warn-text'}>
      {ok ? <CheckCircle2 size={17}/> : <CircleAlert size={17}/>}
      {full ? `${score(v)} / 100 · ${ok ? 'Зачёт по разбору Codex' : 'Требуется доработка'}` : names[v.items[0].status]}
    </h3>
    {v.model && <div className="sub">{[v.model, v.effort].filter(Boolean).join(' · ')}</div>}
    <p>{v.feedback}</p>
    {full && <dl>{v.scores.map((n, i) => <div key={i}><dt>{rubric[i]}</dt><dd>{n} / {limits[i]}</dd></div>)}</dl>}
    {v.blockers.length > 0 && <><h4 className="danger-text">Блокирующие ошибки</h4>
      <ul>{v.blockers.map((b, i) => <li key={i}>{b}</li>)}</ul></>}
    {v.items.map(item => <div className="feedback-item" key={item.id}>
      {full && <button className="link" onClick={() => select(item.id)}>{item.id} · {names[item.status]} <ArrowRight size={14}/></button>}
      <p>{item.note}</p>
    </div>)}
    <h4>Следующий шаг</h4><p>{v.next}</p>
  </div>
}

function WarmupReview({item, check}: {item: Exercise; check: () => void}) {
  const store = useStore()
  const {select} = useNavigation()
  const work = store.get('warmup')
  const attempt = work.history.find(v => v.code === work.code && (v.kind === 'match' || v.kind === 'mismatch'))
  const ok = attempt?.kind === 'match'
  return <div className="review-box">
    <h3 className={cx(ok && 'success-text', !!attempt && !ok && 'warn-text')}>
      {ok ? <CheckCircle2 size={19}/> : attempt ? <CircleAlert size={19}/> : <CheckCheck size={19}/>}
      {ok ? 'Все пять строк совпали' : attempt ? 'Проверь решение' : 'Локальная проверка'}
    </h3>
    <p>{attempt?.summary || 'Тренажёр сверит столбцы, значения и порядок строк с контрольной выборкой.'}</p>
    <p className="sub">За разминку баллы не начисляются.</p>
    {ok ? <button className="btn primary" onClick={() => select(item.practice.tasks[0].id)}>Начать практику<ArrowRight size={16}/></button> :
      <button className="btn soft" onClick={check}>Проверить ещё раз</button>}
  </div>
}

function LocalReview({code, check, result}: {code: string; check: () => void; result?: WorkspaceRun['comparison']}) {
  const db = useDatabase()
  const {panel} = useNavigation()
  const {phase} = useDatabaseStatus()
  const ok = result?.ok
  return <div className="local-check">
    <div className="inline wrap">
      <strong className={cx(ok && 'success-text', !!result && !ok && 'warn-text')}>
        {ok ? 'Результат совпал' : result ? 'Проверь решение' : 'Локальная сверка'}
      </strong>
      {db.sandbox ? <button className="link push" onClick={() => panel('database')}>К режиму чтения</button> :
        <button className="link push" disabled={!code.trim() || phase !== 'ready'} onClick={check}>
          <CheckCheck size={15}/>Выполнить и сверить</button>}
    </div>
    {result && <p role="status">{result.summary}</p>}
    <p className="sub">Тренажёр выполнит весь запрос из редактора и сверит результат на учебных данных. Тренажёр не отправит запрос в Codex. За совпадение баллы не начисляются.</p>
  </div>
}

// The draft may include several queries and comments. Compare the result the
// student actually ran; never replay SQL or mark the whole task as matched.
function OutputCheck({parts, run, project}: {
  parts: NonNullable<Exercise['task']['parts']>; run?: Run; project: boolean
}) {
  const db = useDatabase()
  const {phase} = useDatabaseStatus()
  const {panel} = useNavigation()
  const {notify} = useFeedback()
  const [part, setPart] = useState(parts[0])
  const [result, setResult] = useState<{run: Run; label: string; issue: string}>()
  const answer = run?.answer
  const grid = !db.sandbox && !run?.sandbox && !answer?.error && answer?.grids.length === 1
    ? answer.grids[0] : undefined
  const current = grid && result?.run === run && result?.label === part.label ? result : undefined

  async function compare() {
    if (!run || !grid || phase !== 'ready') return
    try {
      const issue = await discrepancy(part, grid)
      setResult({run, label: part.label, issue})
    } catch {
      notify('Этот браузер не поддерживает локальную сверку.')
    }
  }
  return <div className="local-check">
    <strong>{project ? 'Локальная сверка проекта' : 'Локальная сверка результата'}</strong>
    {parts.length > 1 ? <select aria-label={project ? 'Результат проекта' : 'Результат задания'} value={part.label}
      onChange={e => {setPart(parts[e.target.selectedIndex]); setResult(undefined)}}>
      {parts.map(p => <option key={p.label}>{p.label}</option>)}
    </select> : <span>{part.label}</span>}
    {db.sandbox ? <button className="link" onClick={() => panel('database')}>К режиму чтения</button> :
      <button className="link" disabled={!grid || phase !== 'ready'} onClick={compare}>
        <CheckCheck size={15}/>Сверить последний результат</button>}
    {current && <p role="status" className={current.issue ? 'warn-text' : 'success-text'}>
      {current.label}: {current.issue || 'результат совпал.'}</p>}
    <p className="sub">{grid
      ? `Тренажёр сравнит результат ${run?.partial ? 'выделенного фрагмента' : 'запроса'} без повторного запуска.`
      : 'Выполни запрос в режиме чтения. Если запросов несколько, сначала выдели нужный.'} За совпадение баллы не начисляются.</p>
  </div>
}

function AssessmentCard({id, attempt, expanded}: {id: string; attempt: Assessment; expanded: boolean}) {
  const store = useStore()
  const course = useCourse()
  const {author, select, read} = useNavigation()
  const older = Object.entries(attempt.answers).some(([id, code]) => store.get(id).code !== code)
  const next = store.value.units?.find(u => u.from === id && u.attemptAt === attempt.at)
  const cleared = next && credits(store.value).has(next.id + '.01')
  return <details className="assessment" open={expanded}>
    <summary>Практика · {when(attempt.at)} · {score(attempt.review)} / 100 {older && '· предыдущая версия'}</summary>
    {!passed(attempt.review) && <div className="retake inline wrap">
      {next ? <>
        <button className="link" onClick={() => read(course.byID.get(firstTask(next.id))!.lesson.path)}>Урок {next.id}</button>
        <button className="btn soft" onClick={() => select(firstTask(next.id), cleared ? 'check' : 'task')}>
          {cleared ? 'Пересдача зачтена' : 'Открыть пересдачу'}<ArrowRight size={15}/></button>
      </> : <button className="btn soft" onClick={() => author({from: id, attemptAt: attempt.at})}>
        <RotateCcw size={15}/>Подготовить пересдачу</button>}
    </div>}
    <Report value={attempt.review}/>
    <details><summary>Отправленные ответы</summary>
      {Object.entries(attempt.answers).map(([id, code]) => <div key={id}>
        <div className="inline"><strong>{id}</strong><CopyButton text={code}/></div><pre>{code}</pre>
      </div>)}
    </details>
  </details>
}

export function ReviewPane({item, run, selection, check, attemptAt, resetAttempt}: {
  item: Exercise; run?: WorkspaceRun; selection: () => Fragment; check: () => void; attemptAt?: number; resetAttempt: () => void
}) {
  const store = useStore()
  const reviews = useTutor()
  const {navigate, select, read} = useNavigation()
  const {notify, confirm} = useFeedback()
  const {status, busy, error, last, models, loading} = useReviews()
  const {profile} = useProgress()
  const selected = choice(profile.settings, models)
  const enabled = !busy && status === 'ready' && !loading && selected.valid
  const [share, setShare] = useState(false)
  const {task, practice} = item
  const work = store.get(task.id)
  if (task.id === 'warmup') return <><WarmupReview item={item} check={check}/><Trials item={item} run={run} selection={selection}/>
    <Rating key={'rating-'+task.id} item={item} code={work.code}/></>
  const attempts = profile.practices[practice.id] ?? []
  const chosen = attempts.find(a => a.at === attemptAt)
  const recent = work.history.find(v => v.review)
  const current = run?.code === work.code ? run : undefined
  const sample = current ? outputFor(current) : ''
  const missing = practice.tasks.filter(t => !profile.tasks[t.id]?.code.trim())
  const complete = work.code.trim().length > 0
  async function send(full: boolean) {
    if (!enabled || !selected.model) return
    const id = full ? practice.id : task.id
    const target = full ? practice.tasks : [task]
    const answers = Object.fromEntries(target.map(t => [t.id, store.get(t.id).code]))
    if (Object.values(answers).reduce((sum, code) => sum + bytes(code), 0) > 180 * 1024) {
      notify('Ответы занимают больше 180 КиБ. Сократи текст или проверь задания по отдельности.')
      return
    }
    const output = !full && share ? sample : ''
    if (!await confirm({
      title: full ? 'Отправить практику в Codex?' : 'Отправить решение в Codex?',
      text: `${selected.label}. Тренажёр отправит в Codex ${full ? `ответы на ${taskText(target.length)}` : 'текст ответа'}${output ? ' и фрагмент результата' : ''}, условия практики, материалы урока, учебная схема и критерии проверки. Удали секреты и личные данные. Для проверки нужен интернет. Запрос расходует лимит твоего аккаунта.`, accept: 'Отправить',
    })) return
    if (chosen) resetAttempt()
    const ok = await reviews.check(id, answers, output, selected.model.model, selected.effort)
    notify(ok ? 'Открой разбор Codex на вкладке «Проверка».' : reviews.state().error || 'Проверка отменена.')
  }
  return <div className="review-box">
    {busy && <div className="inline working"><LoaderCircle size={16} className="spin"/>
      Codex проверяет {busy}<button className="link push" onClick={() => reviews.cancel()}><Square size={13}/>Отменить</button>
    </div>}
    {error && (last === task.id || last === practice.id) && <p className="danger-text">{error}</p>}
    {chosen && <>
      <div className="inline wrap"><strong>Выбранная попытка</strong>
        <button className="link push" onClick={resetAttempt}>Все попытки</button></div>
      <AssessmentCard id={practice.id} attempt={chosen} expanded/>
    </>}
    {task.check && <LocalReview code={work.code} check={check} result={current?.comparison}/>}
    {task.parts && <OutputCheck key={task.id} parts={task.parts} project={item.lesson.id === '15.08'}
      run={current}/>}
    <Trials item={item} run={run} selection={selection}/>
    <Rating key={'rating-'+task.id} item={item} code={work.code}/>
    {recent?.review && <section>
      <div className="kicker">Codex · {when(recent.at)}{recent.code !== work.code && ' · До изменений'}</div>
      <Report value={recent.review}/>
    </section>}
    {!chosen && attempts.map((attempt, i) => <AssessmentCard key={attempt.at} id={practice.id} attempt={attempt} expanded={i === 0}/>)}
    <div className="inline section-head">
      <h3>Задание {task.number}</h3>
      <button className="link push" disabled={!complete && !work.done} onClick={() => store.update(task.id, {done: !work.done})}>
        {work.done ? <><CheckCircle2 size={16}/>Снять отметку</> : <><Circle size={16}/>Отметить выполненным</>}
      </button>
    </div>
    <p className="sub">Отметка о выполнении влияет только на личный прогресс. Для разбора решения отправь ответ в Codex. Он проверит текст без запуска SQL.</p>
    <TutorAccess/>
    {sample && <><label className="choice"><input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)}/>Приложить фрагмент результата</label>
      {share && <pre className="sample">{sample}</pre>}</>}
    <button className="btn soft" disabled={!complete || !enabled} onClick={() => send(false)}>
      <CloudUpload size={16}/>Разобрать в Codex
    </button>
    <hr/>
    <div className="inline section-head"><h3>Практика {practice.id}</h3>
      <button className="link push" onClick={() => read(practice.path)}>Критерии</button></div>
    <p className="sub">Ответов: {practice.tasks.length - missing.length} из {practice.tasks.length}. Codex оценивает практику целиком. Для зачёта нужно не менее 70 баллов. Если есть блокирующая ошибка или не удалось проверить обязательное требование, практика не засчитывается.</p>
    <div className="inline wrap">
      <button className="btn soft" disabled={!!missing.length || !enabled} onClick={() => send(true)}>
        <CloudUpload size={16}/>Отправить практику
      </button>
      {missing.length > 0 && missing[0] !== task && <button className="link" onClick={() => select(missing[0].id)}>
        К заданию {missing[0].number}<ArrowRight size={15}/></button>}
      <button className="link" onClick={() => navigate('progress')}>Следующий шаг<ArrowRight size={15}/></button>
    </div>
  </div>
}

export function HistoryPane({id, restore, save}: {id: string; restore: (s: string) => void; save: () => void}) {
  const store = useStore()
  const w = store.get(id)
  return <div className="history-list">
    <div className="inline section-head">
      <span className="sub">Последние 20 версий</span>
      <button className="link push" onClick={save} disabled={!w.code.trim()}><Check size={15}/>Сохранить версию</button>
    </div>
    {!w.history.length && <Empty icon={History} title="Версий пока нет">Черновик сохраняется автоматически. Ctrl + S создаёт отдельную версию.</Empty>}
    {w.history.map((v, i) => <details key={`${v.at}:${i}`}>
      <summary>
        <span>{actions[v.kind]}</span>
        {v.kind === 'review' && v.review && <span>{names[v.review.items[0].status]}</span>}
        <time>{when(v.at)}</time>
      </summary>
      {v.summary && <p>{v.summary}</p>}
      {v.review && <Report value={v.review}/>}
      <pre><SQLText code={v.code}/></pre>
      <div className="inline"><CopyButton text={v.code} label="Копировать версию"/>
        <button className="link" onClick={() => restore(v.code)} disabled={v.code === w.code}>
          {v.code === w.code ? <><RotateCcw size={14}/>Совпадает с редактором</> : <><Undo2 size={15}/>Восстановить</>}
        </button>
      </div>
    </details>)}
  </div>
}
