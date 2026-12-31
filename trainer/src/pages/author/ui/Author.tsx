import {useEffect, useRef, useState} from 'react'
import {BookPlus, Check, Download, ExternalLink, FileUp, LoaderCircle, Sparkles, Square} from 'lucide-react'
import {material, reference, taskText, type Unit} from '../../../entities/course'
import {useDatabase} from '../../../entities/database'
import {score, useProgress, useStore} from '../../../entities/profile'
import {choice, TutorAccess, useReviews, useTutor} from '../../../features/tutor'
import {api, message} from '../../../shared/api'
import {bytes, download, when} from '../../../shared/lib'
import type {Origin} from '../../../shared/navigation'
import {Dialog, useFeedback} from '../../../shared/ui'

function Preview({unit}: {unit: Unit}) {
  const l = unit.content
  return <article className="lesson-preview">
    <div className="kicker">{unit.kind === 'import' ? 'Файл JSON' : [unit.model, unit.effort].filter(Boolean).join(' · ')} · {taskText(l.tasks.length)}</div>
    <h2>{l.title}</h2><p>{l.objective}</p>
    {unit.focus && <p className="sub">Задания для повторения: {unit.focus.join(', ')}.</p>}
    <p><b>Нужно знать:</b> {l.prerequisites}</p>
    <ul>{l.focus.map((f,i) => <li key={i}>{f}</li>)}</ul>
    {l.sections.map((s,i) => <section key={i}>
      <h3>{i+1}. {s.title}</h3><p>{s.body}</p><pre>{s.sql}</pre>
      <p><b>Ожидаемый результат:</b> {s.expected}</p><p><b>Граничный случай:</b> {s.pitfall}</p>
    </section>)}
    <h3>Самопроверка</h3><ol>{l.questions.map((t,i) => <li key={i}>{t}</li>)}</ol>
    <div className="inline wrap">{l.reading.map(key =>
      <a className="link" href={reference(key)} target="_blank" rel="noreferrer" key={key}>{key}<ExternalLink size={13}/></a>)}</div>
    <h3>Практика</h3><p>{l.context}</p>
    <ul>{l.rules.map((t,i) => <li key={i}>{t}</li>)}</ul>
    <h4>Блокирующие ошибки</h4>
    <ul>{l.blockers.map((t,i) => <li key={i}>{t}</li>)}</ul>
    {l.tasks.map((t,i) => <p key={i}><b>{t.block} · {i+1}.</b> {t.text}
      {!!t.targets.length && <small>Повторение: {t.targets.join(', ')}</small>}</p>)}
  </article>
}

type Props = {origin: Origin|null; close: () => void; added: (path: string) => void}

export function Author({origin, close, added}: Props) {
  const store = useStore()
  const reviews = useTutor()
  const db = useDatabase()
  const {notify, confirm} = useFeedback()
  const {profile} = useProgress()
  const {status, busy, loading, models} = useReviews()
  const selected = choice(profile.settings, models)
  const attempt = origin && profile.practices[origin.from]?.find(a => a.at === origin.attemptAt)
  const [share, setShare] = useState(false)
  const [topic, setTopic] = useState('')
  const [error, setError] = useState('')
  const [unit, preview] = useState<Unit>()
  const [wait, setWait] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const enabled = status === 'ready' && selected.valid && !loading && !busy && !wait &&
    !!(origin ? attempt : topic.trim() && bytes(topic) <= 2000)
  useEffect(() => {if (!reviews.state().status) void reviews.refresh()}, [reviews])

  async function action(run: () => Promise<void>) {
    if (wait) return
    setError('')
    setWait(true)
    try {await run()}
    catch (e) {
      setError(e instanceof DOMException && e.name === 'AbortError' ?
        'Создание урока отменено. Профиль не изменился. Отправленный запрос мог израсходовать часть лимита Codex.' : message(e))
    } finally {setWait(false)}
  }
  async function generate() {
    if (!enabled || !selected.model) return
    const data = origin ? `условия практики ${origin.from}, материалы урока, разбор выбранной попытки и номера заданий для повторения${share ? ', а также ответы этой попытки' : ''}` : 'указанную тему'
    if (!await confirm({title: 'Отправить запрос в Codex?', accept: 'Отправить',
      text: `${selected.label}. Тренажёр отправит в Codex ${data}, схему учебной базы и правила составления урока. Для этого нужен интернет. Запрос расходует лимит твоего аккаунта. Удали из материалов личные данные и секреты.`})) return
    const model = selected.model.model
    await action(async () => preview(await reviews.generate({
      kind: origin ? 'retake' : 'lesson', ...origin, topic: topic.trim(), share, model, effort: selected.effort,
    })))
  }
  async function add() {
    if (!unit || busy) return
    if (db.state().phase === 'busy') return setError('Дождись, пока запрос выполнится, или останови его.')
    await action(async () => {
      const p = store.value
      await store.replace({...p, units: [...p.units ?? [], unit]})
      added(material(unit).lesson.chapters[0])
      notify('Урок добавлен в раздел «Мои уроки».')
    })
  }
  const title = unit ? 'Предпросмотр урока' : origin ? 'Персональная пересдача' : 'Новый урок'
  return <Dialog title={title} prefix={<BookPlus size={20}/>} className="author" onClose={() => {
    if (!unit) close()
    else void confirm({title: 'Закрыть без добавления?', text: 'Этот урок не сохранится. Остальные уроки останутся в курсе.', accept: 'Закрыть'}).then(ok => {if (ok) close()})
  }} busy={wait}>
    <div className="author-body scroll" key={unit?.id ?? 'form'}>
      {unit ? <>
        <p className="sub">Тренажёр проверил структуру урока без запуска SQL. Прочитай условия заданий и проверь, верно ли описаны результаты примеров.</p>
        <Preview unit={unit}/>
      </> : <>
        {origin && attempt ? <>
          <div className="kicker">Практика {origin.from} · {when(attempt.at)} · {score(attempt.review)} из 100</div>
          <h3>Повторение по результатам проверки</h3>
          <p>{attempt.review.feedback}</p>
          {attempt.review.blockers.map((b,i) => <p key={i} className="warn-text">{b}</p>)}
          <p>Codex получит условия, отзыв и номера заданий для повторения. В новый урок войдут объяснения и другие упражнения. Исходная оценка и решения сохранятся.</p>
          <label className="choice"><input type="checkbox" checked={share} disabled={wait} onChange={e => setShare(e.target.checked)}/>
            Передать также мои ответы из этой попытки</label>
        </> : <label>Что хочешь изучить или повторить?
          <textarea data-autofocus value={topic} disabled={wait} rows={4} maxLength={2000}
            placeholder="Например: сравнение продаж по месяцам, включая месяцы без заказов. Я уже знаю GROUP BY."
            onChange={e => setTopic(e.target.value)}/>
          <span className={bytes(topic) > 2000 ? 'danger-text' : 'sub'}>{bytes(topic)} / 2000 байт</span>
        </label>}
        <TutorAccess/>
        <p className="sub">Перед добавлением в курс ты сможешь просмотреть урок. В нём будут объяснения, примеры, источники и 12–20 заданий.</p>
        {!origin && <section className="lesson-import">
          <h3>Урок из файла</h3>
          <p className="sub">Скачай описание формата урока и учебной базы. Передай файл и тему урока в Codex. Полученный урок открой в формате JSON (до 192 КиБ). Для импорта вход в Codex не нужен.</p>
          <div className="inline wrap">
            <button className="btn soft" disabled={wait} onClick={() => action(async () => {
              download('SQL-Learn-lesson-format.json', JSON.stringify(await api('lesson/schema'), null, 2), 'application/json')
            })}><Download size={16}/>Скачать формат</button>
            <button className="btn soft" disabled={wait || !!busy} onClick={() => file.current?.click()}><FileUp size={16}/>Открыть JSON</button>
            <input ref={file} hidden aria-label="Файл урока" type="file" accept=".json,application/json" onChange={e => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void action(async () => {
                if (f.size > 192 * 1024) throw new Error('Размер файла превышает 192 КиБ.')
                let data: unknown
                try {data = JSON.parse(await f.text())} catch {throw new Error('Нужен файл урока в формате JSON.')}
                preview(await api<Unit>('lesson/preview', data))
              })
            }}/>
          </div>
        </section>}
      </>}
    </div>
    {error && <div role="alert" className="setting-error">{error}</div>}
    <footer className="actions inline wrap">
      {wait ? <><LoaderCircle size={18} className="spin"/>{busy ? 'Codex пишет урок…' : 'Проверяем данные…'}
        {busy && <button className="btn soft push" onClick={() => reviews.cancel()}><Square size={14}/>Остановить</button>}</> :
        unit ? <>
          <button className="btn soft" onClick={() => {setError(''); preview(undefined)}}>Назад</button>
          <button className="btn primary push" disabled={!!busy} onClick={add}><Check size={16}/>Добавить в курс</button>
        </> : <button className="btn primary push" disabled={!enabled} onClick={generate}><Sparkles size={16}/>
          {origin ? 'Создать пересдачу' : 'Создать с Codex'}</button>}
    </footer>
  </Dialog>
}
