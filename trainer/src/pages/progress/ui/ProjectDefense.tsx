import {useMemo} from 'react'
import {CheckCircle2, Download} from 'lucide-react'
import type {Project} from '../../../entities/course'
import type {ProjectWork} from '../../../entities/profile'
import {Prose} from '../../../features/reading'
import {download, when} from '../../../shared/lib'
import {correct, missingProof, type UpdateProject} from './projectProof'
import {Version} from './ProjectSolution'

type Props = {project:Project; work?:ProjectWork; update:UpdateProject; go:(stage:string)=>void}

export function ProjectDefense({project,work,update,go}:Props) {
  const tasks = work?.tasks
  const proof = useMemo(()=>missingProof(project,work),[project,tasks])
  const ready = project.stages.every(s=>tasks?.[s.id]?.done)
  const checked = project.metrics.every(m=>correct(m,work?.answers?.[m.id] ?? ''))
  const done = ready && !proof && checked && !!work?.defense?.trim()
  const defended = done && work?.defended
  function save() {
    const stages = project.stages.map(({id,title})=>{
      const task = tasks?.[id]
      return {id,title,done:task?.done,version:task?.versions[0]}
    })
    const metrics = project.metrics.map(({id,title,sample})=>({id,title,input:sample.input,answer:work?.answers?.[id]}))
    const record = {project:project.id,title:project.title,stages,metrics,defense:work?.defense,defended:defended || undefined}
    download(project.id+'-defense.json',JSON.stringify(record,null,2),'application/json')
  }
  return <article className="project-stage">
    <section className="panel project-work">
      <h2>Защита проекта</h2>
      <Prose text={project.deliverable}/>
      {project.stages.map(s=>{
        const task = tasks?.[s.id]
        return <details key={s.id}>
          <summary>{s.title} · {task?.done?'готово':'этап не завершён'}</summary>
          {task?.versions[0] && <Version version={task.versions[0]}/>}
          <button className="link" onClick={()=>go(s.id)}>Открыть этап</button>
        </details>
      })}
      {proof && <p className="warn-text">{proof}</p>}
      {project.environment!=='local' && <p className="sub">Тренажёр проверяет состав материалов. Условия опыта и происхождение данных нужно обосновать на защите.</p>}
    </section>
    <section className="panel project-work">
      <h3>Контрольные примеры</h3>
      <p>Посчитай показатели на небольших наборах данных. Укажи единицы измерения в ответе.</p>
      {project.metrics.map(m=>{
        const value = work?.answers?.[m.id] ?? ''
        const result = !value.trim() ? '' : correct(m,value) ? 'correct' : 'wrong'
        return <div key={m.id} className="metric-check" data-id={m.id} data-result={result}>
          <h4>{m.title}</h4>
          <Prose text={m.method}/><Prose text={m.control}/><Prose text={m.sample.input}/>
          <input value={value} aria-label={'Ответ · '+m.title} placeholder="Ответ с единицами измерения"
            onChange={e=>update({type:'answer',metric:m.id,text:e.target.value})}/>
          <p role="status">{result==='correct' ? 'Ответ верный.' : result==='wrong' ?
            'Проверь значение и единицы измерения. '+m.error : ''}</p>
        </div>
      })}
      <details><summary>Как найти ошибку</summary><Prose text={project.mistake}/></details>
    </section>
    <section className="panel project-work">
      <h3>Выводы</h3>
      <ul>{project.defense.map(line=><li key={line}><Prose text={line}/></li>)}</ul>
      <label>Текст защиты
        <textarea rows={7} aria-label="Текст защиты" value={work?.defense ?? ''}
          onChange={e=>update({type:'defense',text:e.target.value})}/>
      </label>
      <p className="sub">Когда проверишь работу по всем критериям, отметь защиту. Эта отметка не влияет на зачёты за практики.</p>
      {defended ? <div className="inline wrap project-defended"><CheckCircle2 size={18}/>Защита завершена · {when(defended)}</div> :
        <button className="btn primary" disabled={!done}
          onClick={()=>update({type:'defend',required:project.stages.map(s=>s.id)})}>Завершить защиту</button>}
      <button className="link" onClick={save}><Download size={15}/>Скачать материалы защиты</button>
    </section>
  </article>
}
