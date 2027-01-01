import {useMemo, useState} from 'react'
import {useCourse} from '../../../entities/course'
import {useProgress, type Profile} from '../../../entities/profile'
import {when} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'

const events = {
  independent:'Самостоятельное решение', assisted:'Решение с помощью', difficult:'Возникли трудности',
  prediction:'Прогноз', observation:'Наблюдение на стенде', revision:'Версия ответа', comparison:'Сравнение запросов',
  save:'Сохранение', run:'Запуск', error:'Ошибка', review:'Отзыв', restore:'Восстановление', reset:'Сброс',
  match:'Результат совпал', mismatch:'Результат отличается', manual:'Проверка по критериям', observed:'Результат получен',
  ok:'Принято', revise:'Нужно исправить', unclear:'Недостаточно данных',
}
type Entry = {id:string; at:number; label:string; note?:string; problem?:boolean; code?:string; answer?:string}

function history(profile:Profile, ids:Set<string>) {
  const entries:Entry[] = []
  for (const id of ids) {
    const work = profile.tasks[id]
    if (!work) continue
    const seen = new Set<string>()
    for (const e of work.study ?? []) {
      if (e.kind === 'trial') seen.add([e.at,e.part,e.input].join('/'))
      const label = e.kind === 'trial' ? events[e.result] + ' · часть ' + (e.part+1) + ', набор ' + (e.input+1) : events[e.kind]
      entries.push({id,at:e.at,label:label + (e.due ? ' · повторить ' + when(e.due) : ''),note:e.detail,
        code:e.code,answer:e.answer,problem:e.kind==='assisted'||e.kind==='difficult'||e.result==='error'||e.result==='mismatch'})
    }
    for (const e of work.evidence ?? []) {
      if (!seen.has([e.at,e.part,e.input].join('/'))) entries.push({id,at:e.at,
        label:events[e.status] + ' · часть ' + (e.part+1) + ', набор ' + (e.input+1),
        answer:e.answer,note:e.detail,problem:e.status==='error'||e.status==='mismatch'})
    }
    for (const v of work.history) {
      const item = v.review?.items.find(i => i.id === id)
      entries.push({id,at:v.at,label:events[v.kind],code:v.code,note:item?.note || v.review?.feedback || v.summary,
        problem:item ? item.status!=='ok' : v.kind==='mismatch'||v.kind==='error'})
    }
  }
  for (const list of Object.values(profile.practices)) for (const a of list) {
    for (const item of a.review.items) if (ids.has(item.id)) entries.push({id:item.id,at:a.at,
      label:'Практика · '+events[item.status],note:item.note,code:a.answers[item.id],problem:item.status!=='ok'})
  }
  return entries.sort((a,b) => b.at-a.at)
}

export function StudyHistory({skill}:{skill?:string}) {
  const course = useCourse()
  const {profile} = useProgress()
  const {select,study} = useNavigation()
  const [filter,change] = useState(skill ?? '')
  const [errors,toggle] = useState(false)
  const [limit,more] = useState(30)
  const entries = useMemo(() => history(profile,new Set(course.skills.find(s => s.id===filter)?.tasks ?? course.byID.keys()))
    .filter(e => !errors || e.problem),[course,profile,filter,errors])
  return <>
    <div className="inline wrap study-filters">
      <select aria-label="История по навыку" value={filter} onChange={e => {change(e.target.value); more(30)}}>
        <option value="">Все навыки</option>
        {course.skills.map(s => <option key={s.id} value={s.id}>{s.id} · {s.title}</option>)}
      </select>
      <label className="inline"><input type="checkbox" checked={errors} onChange={() => toggle(!errors)}/>Только трудности</label>
      {filter && <button className="link" onClick={() => study({view:'map',skill:filter})}>О навыке</button>}
    </div>
    {!entries.length && <p>{errors ? 'Трудностей пока не отмечено.' : 'Пока нет данных'}</p>}
    <div className="study-log">
      {entries.slice(0,limit).map((e,i) => <article key={[e.id,e.at,i].join('/')} className="panel">
        <div className="inline wrap">
          <button className="link" onClick={() => select(e.id,'check')}>{e.id==='warmup'?'Разминка':e.id}</button>
          <b className={e.problem?'danger-text':''}>{e.label}</b>
          <time className="push">{new Date(e.at).toLocaleString('ru-RU')}</time>
        </div>
        {e.note && <p>{e.note}</p>}
        {e.code ? <details><summary>Ответ {e.answer?.slice(0,8)}</summary><pre>{e.code}</pre></details> :
          e.answer && <small>Версия {e.answer.slice(0,8)}</small>}
      </article>)}
      {limit<entries.length && <button className="btn soft" onClick={() => more(limit+30)}>Показать ещё</button>}
    </div>
  </>
}
