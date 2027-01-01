import {useEffect} from 'react'
import {ArrowLeft, Check, ChevronRight, Flag, FolderOpen} from 'lucide-react'
import {useCourse, type Project, type ProjectStage} from '../../../entities/course'
import {useProgress, useStore, type ProjectWork} from '../../../entities/profile'
import {Prose} from '../../../features/reading'
import {message} from '../../../shared/api'
import {useNavigation, type StudyTarget} from '../../../shared/navigation'
import {useFeedback} from '../../../shared/ui'
import type {UpdateProject} from './projectProof'
import {ProjectDefense} from './ProjectDefense'
import {ProjectSolution} from './ProjectSolution'
import './projects.css'

const environments = {local:'PGlite', postgres:'PostgreSQL', sessions:'PostgreSQL · несколько сеансов'}

function position(project:Project, work?:ProjectWork) {
  const count = project.stages.filter(s => work?.tasks[s.id]?.done).length
  return work?.defended ? 'Защита завершена' : 'Завершено этапов · '+count+' из '+project.stages.length
}

function Catalog() {
  const {data:{projects}} = useCourse()
  const {profile:{learning}} = useProgress()
  const {study} = useNavigation()
  const current = projects.find(p=>p.id===learning?.project)
  const open = (project:Project) => study({view:'projects',project:project.id})
  return <>
    {current && <button className="btn soft" onClick={()=>open(current)}>
      <FolderOpen size={16}/>Продолжить · {current.title}
    </button>}
    <div className="project-list">
      {projects.map((p,i)=><article className="panel" key={p.id}>
        <span className="kicker">{String(i+1).padStart(2,'0')} · {environments[p.environment]}</span>
        <h2><button onClick={()=>open(p)}>{p.title}<ChevronRight size={20}/></button></h2>
        <Prose text={p.brief}/>
        <span className="sub">{position(p,learning?.projects?.[p.id])}</span>
      </article>)}
    </div>
  </>
}

function Preparation({stage}:{stage:ProjectStage}) {
  const course = useCourse()
  const {read,study,select} = useNavigation()
  const guides = [...stage.materials,...stage.labs]
  return <details className="project-links">
    <summary>Материалы и задания по теме</summary>
    <h4>Навыки</h4>
    <div className="inline wrap">
      {stage.skills.map(id=><button key={id} className="btn soft" onClick={()=>study({view:'map',skill:id})}>
        {course.skills.find(s=>s.id===id)?.title ?? id}
      </button>)}
    </div>
    <h4>Главы и лабораторные работы</h4>
    {guides.map(path=><button className="link" key={path} onClick={()=>read(path)}>{course.titles.get(path) ?? path}</button>)}
    <h4>Задания</h4>
    <div className="inline wrap">
      {stage.exercises.map(id=><button className="link" key={id} onClick={()=>select(id)}>{id}</button>)}
    </div>
  </details>
}

function ProjectPage({project,target}:{project:Project;target:StudyTarget}) {
  const {study} = useNavigation()
  const store = useStore()
  const {notify} = useFeedback()
  const {profile:{learning}} = useProgress()
  const work = learning?.projects?.[project.id]
  const selected = target.stage ?? work?.stage
  const index = Math.max(0,project.stages.findIndex(item=>item.id===selected))
  const stage = project.stages[index]
  const next = project.stages[index+1]
  const defense = selected==='defense'
  const id = defense ? 'defense' : stage.id
  const go = (stage:string) => study({view:'projects',project:project.id,stage})
  const update:UpdateProject = action => {
    try {
      store.project(project.id,id,action,['edit','defense','answer'].includes(action.type) ? 400 : 0)
      return true
    } catch (reason) {notify(message(reason)); return false}
  }
  useEffect(()=>{
    if (store.value.learning?.project!==project.id || store.value.learning?.stage!==id) {
      store.project(project.id,id,{type:'open'})
    }
  },[store,project.id,id])
  const goal = learning?.goal?.kind==='project' && learning.goal.id===project.id
  return <div className="project-page" data-project={project.id} data-stage={id}>
    <header>
      <div className="inline wrap">
        <button className="link" onClick={()=>study({view:'projects'})}><ArrowLeft size={16}/>Все проекты</button>
        <span className="sub">{environments[project.environment]}</span>
        {goal ? <button className="link push" onClick={()=>study({view:'route'})}><Flag size={16}/>К маршруту</button> :
          <button className="link push" onClick={()=>store.change({learning:{...learning,goal:{kind:'project',id:project.id}}})}>
            <Flag size={16}/>Выбрать целью
          </button>}
      </div>
      <h2>{project.title}</h2>
      <Prose text={project.brief}/>
      <details open={index===0 && !defense}>
        <summary>Исходные данные и результат</summary>
        <Prose text={project.data}/><Prose text={project.deliverable}/>
      </details>
    </header>
    <nav className="project-stages" aria-label="Этапы проекта">
      <span className="sub">{position(project,work)}</span>
      {project.stages.map((s,i)=><button key={s.id} aria-pressed={id===s.id} onClick={()=>go(s.id)}>
        <span>{work?.tasks[s.id]?.done ? <Check size={16} aria-label="Готово"/> : i+1}</span>{s.title}
      </button>)}
      <button aria-pressed={defense} onClick={()=>go('defense')}><Flag size={16}/>Защита проекта</button>
    </nav>
    {defense ? <ProjectDefense project={project} work={work} update={update} go={go}/> :
      <article className="project-stage" key={stage.id}>
        <div className="panel">
          <span className="kicker">Этап {index+1} из {project.stages.length}</span>
          <h2>{stage.title}</h2>
          <Prose text={stage.task}/>
          <h3>Как проверить результат</h3>
          <Prose text={stage.check}/>
          <Preparation stage={stage}/>
        </div>
        <ProjectSolution project={project} stage={stage} draft={work?.tasks[stage.id]} update={update}/>
        <div className="inline wrap">
          {!!index && <button className="link" onClick={()=>go(project.stages[index-1].id)}>Предыдущий этап</button>}
          <button className="btn soft push" onClick={()=>go(next?.id ?? 'defense')}>
            {next?'Следующий этап':'К защите'}<ChevronRight size={16}/>
          </button>
        </div>
      </article>}
  </div>
}

export function ProjectsPage({target}:{target:StudyTarget}) {
  const project = useCourse().data.projects.find(item=>item.id===target.project)
  return project ? <ProjectPage key={project.id} project={project} target={target}/> : <Catalog/>
}
