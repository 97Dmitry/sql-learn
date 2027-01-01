import {useEffect, useRef, useState} from 'react'
import {CalendarDays} from 'lucide-react'
import {fingerprint, useCourse, type Exercise} from '../../../entities/course'
import {useProgress, useStore} from '../../../entities/profile'
import {when} from '../../../shared/lib'
import {useFeedback} from '../../../shared/ui'
import {diagnose, schedule} from '../model/study'
import './rating.css'

type Mark = 'independent'|'difficult'|'assisted'|'prediction'|'observation'|'revision'
const actions: Record<Mark,string> = {
  independent:'Решил самостоятельно', assisted:'Понадобилась помощь', difficult:'Пока не получилось',
  prediction:'Записать прогноз', observation:'Записать наблюдение', revision:'Сохранить версию',
}

export function Rating({item,code,onRate,expanded=false}: {
  item:Exercise; code:string; onRate?:() => void; expanded?:boolean
}) {
  const {profile} = useProgress()
  const course = useCourse()
  const store = useStore()
  const {notify} = useFeedback()
  const id = item.task.id
  const trials = item.task.trials?.parts ?? []
  const lab = trials.some(p => p.kind === 'lab')
  const required = trials.some(p => p.kind==='lab' && !p.optional)
  const [note,write] = useState('')
  const [saving,setSaving] = useState(false)
  const [hash,setHash] = useState('')
  const current = useRef(code)
  current.current = code
  useEffect(() => {
    let active = true
    setHash('')
    if (lab) fingerprint(code).then(v => {if (active) setHash(v)})
    return () => {active=false}
  }, [code,lab])
  const events = profile.tasks[id]?.study ?? []
  const previous = events.find(e => e.due)
  const observations = events.filter(e => (e.kind==='observation' || e.kind==='prediction') && e.answer===hash)
  const observed = observations.some(e => e.kind==='observation') ||
    profile.tasks[id]?.evidence?.some(e => e.answer===hash && e.status==='manual' && trials[e.part]?.kind==='lab') ||
    events.some(e => e.answer===hash && e.kind==='trial' && e.result==='manual' && trials[e.part]?.kind==='lab')
  async function mark(kind:Mark) {
    if (saving) return
    setSaving(true)
    try {
      const answer = await fingerprint(code)
      if (code !== current.current || course.byID.get(id)?.task !== item.task) return
      if (kind==='independent' && required && (answer!==hash || !observed)) return
      const at = Date.now()
      const fields = {at,answer,detail:note.trim(),code:new TextEncoder().encode(code).length<=4096 ? code : undefined}
      if (kind==='prediction' || kind==='observation' || kind==='revision') {
        store.study(id,{kind,...fields})
        notify('Запись сохранена в истории навыка.')
      } else {
        const dates = schedule(diagnose(course,store.value,at),id,kind,at)
        store.study(id,{kind,...fields,...dates})
        notify('Следующее повторение — '+when(dates.due))
        onRate?.()
      }
      write('')
    } catch {notify('Не удалось сохранить результат. Проверь, доступно ли локальное хранилище.')}
    finally {setSaving(false)}
  }
  const action = (kind:Mark,blocked=false) => <button className="btn soft" disabled={saving || blocked}
    onClick={() => mark(kind)}>{actions[kind]}</button>
  return <details className="study-rating" open={expanded || undefined}>
    <summary><CalendarDays size={16}/>Повторение{previous?.due && ' · ' + when(previous.due)}</summary>
    {lab && <p>{!required && 'Если задание требует опыта, заполни протокол. '}Перед опытом запиши прогноз. После опыта опиши, что произошло на стенде, и сравни результат с прогнозом.</p>}
    {lab && observations.slice(0,2).reverse().map(e => <p key={e.at}>{e.kind==='prediction' ? 'Прогноз' : 'Наблюдение'} · {e.detail}</p>)}
    <label>{lab ? 'Прогноз, наблюдение или заметка' : 'Что вызвало трудности или помогло решить задание'}
      <textarea rows={2} maxLength={480} placeholder={lab ? 'Опиши результат' : 'Заметка по желанию'} value={note} onChange={e => write(e.target.value)}/>
    </label>
    {lab && <div className="inline wrap">{action('prediction',!note.trim())}{action('observation',!note.trim())}</div>}
    <p>После первого самостоятельного решения повтори тему через сутки. Следующие интервалы составят три и семь дней. Если возникнут трудности, повтори тему завтра. Отметка не влияет на зачёт.</p>
    {required && !observed && <p className="sub">Чтобы отметить самостоятельное решение, запиши наблюдение для этой версии ответа.</p>}
    <div className="inline wrap">
      {action('independent',required ? !observed : !code.trim())}
      {action('assisted')}{action('difficult')}
    </div>
    {expanded && action('revision',!code.trim())}
    {new TextEncoder().encode(code).length>4096 && <p className="sub">Ответ длиннее 4 КиБ. В историю попадёт только его отпечаток. Сохрани текст отдельно.</p>}
  </details>
}
