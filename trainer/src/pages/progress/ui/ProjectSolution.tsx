import {useState} from 'react'
import {Archive, Check, Paperclip} from 'lucide-react'
import type {Project, ProjectStage} from '../../../entities/course'
import {projectLimits, type ProjectDraft, type ProjectEvidence, type ProjectVersion} from '../../../entities/profile'
import {message} from '../../../shared/api'
import {download, when} from '../../../shared/lib'
import {useFeedback} from '../../../shared/ui'
import {ProjectEditor} from './ProjectEditor'
import {evidence, kinds, type UpdateProject} from './projectProof'

type Props = {project:Project; stage:ProjectStage; draft?:ProjectDraft; update:UpdateProject}

export function Materials({items,remove}:{items:ProjectEvidence[];remove?:(i:number)=>void}) {
  return <ol className="project-evidence">
    {items.map((item,i)=><li key={i} data-kind={item.kind}>
      <details>
        <summary>{kinds[item.kind]}</summary>
        <pre tabIndex={0}>{item.text}</pre>
        <button className="link" onClick={()=>download(item.kind+'-'+(i+1)+
          (item.kind==='journal' ? '.json' : '.txt'),item.text)}>Скачать материал</button>
      </details>
      {remove && <button className="link" onClick={()=>remove(i)}>Убрать</button>}
    </li>)}
  </ol>
}

export function Version({version}:{version:ProjectVersion}) {
  return <>
    <p className="sub">Версия №{version.at} · {when(version.at)}</p>
    {version.code && <pre tabIndex={0}>{version.code}</pre>}
    {version.note && <p className="project-note">{version.note}</p>}
    <Materials items={version.evidence}/>
  </>
}

export function ProjectSolution({project,stage,draft,update}:Props) {
  const {notify,confirm} = useFeedback()
  const [kind,pick] = useState<ProjectEvidence['kind']>('check')
  const [text,change] = useState('')
  const [error,fail] = useState('')
  const code = draft?.code ?? ''
  const note = draft?.note ?? ''
  const versions = draft?.versions ?? []
  const head = versions[0]
  const current = head && head.code===code
  const files = current ? head.evidence : []
  const save = (items:ProjectEvidence[],done=false) => update({type:done?'done':'save',evidence:items})
  function attach(item:ProjectEvidence) {
    try {
      if (save([...files,evidence(item.kind,item.text)])) {
        fail('')
        notify('Материал сохранён вместе с версией решения.')
        return true
      }
    } catch (reason) {fail(message(reason))}
    return false
  }
  async function restore(version:ProjectVersion) {
    if (!await confirm({title:'Восстановить версию?',text:'Текущий черновик будет заменён. Тренажёр вернёт текст и материалы выбранной версии и снимет отметку о завершении.',accept:'Восстановить'})) return
    if (update({type:'restore',at:version.at})) save(version.evidence)
  }
  return <>
    <ProjectEditor project={project} stage={stage} code={code}
      edit={code=>update({type:'edit',code})} attach={attach}/>
    <section className="panel project-work">
      <h3>Решение и проверка</h3>
      <label>Заметки к этапу
        <textarea rows={4} aria-label="Заметки к этапу" value={note} onChange={e=>update({type:'edit',note:e.target.value})}
          placeholder="Опиши условия опыта и объясни полученный результат."/>
      </label>
      <p className="sub">Черновик сохраняется автоматически. Если изменишь SQL, материалы останутся у предыдущей версии.</p>
      <Materials items={files} remove={index=>save(files.filter((_,i)=>i!==index))}/>
      <div className="inline wrap">
        <select aria-label="Тип материала" value={kind} onChange={e=>pick(e.target.value as ProjectEvidence['kind'])}>
          {Object.entries(kinds).map(([id,title])=><option value={id} key={id}>{title}</option>)}
        </select>
        <label className="project-file">Загрузить из файла
          <input type="file" accept=".json,.jsonl,.txt,.sql,.md,.csv" onChange={async e=>{
            const file=e.target.files?.[0]
            e.target.value=''
            if (!file) return
            try {
              if (file.size>(kind==='journal'?projectLimits.journal:projectLimits.text)) throw Error('Размер файла превышает предел для этого типа материала.')
              change(await file.text())
            } catch (reason) {fail(message(reason))}
          }}/>
        </label>
      </div>
      {(kind==='postgres' || kind==='journal') && <p className="sub">{kind==='postgres' ?
        'Вставь JSON из PostgreSQL с фактическими измерениями. План из локальной базы не подтверждает опыт на сервере.' :
        'Выбери экспорт журнала Docker или PGlite либо файл JSONL из psql.'}</p>}
      <textarea rows={3} value={text} onChange={e=>change(e.target.value)} aria-label="Материал для защиты"
        placeholder="Вставь результат сверки, план или наблюдения. Удали пароли и личные данные."/>
      <button className="btn outline" disabled={!text.trim()} onClick={()=>{if (attach({kind,text})) change('')}}>
        <Paperclip size={15}/>Приложить материал
      </button>
      {error && <p role="alert" className="bad-text">{error}</p>}
      <div className="inline wrap">
        <button className="btn soft" onClick={()=>{if (save(files)) notify('Версия сохранена.')}}>
          <Archive size={16}/>Сохранить версию
        </button>
        <button className="btn primary" disabled={!files.length || !!draft?.done || !!text.trim()}
          onClick={()=>save(files,true)}><Check size={16}/>{draft?.done?'Этап завершён':'Завершить этап'}</button>
      </div>
      {!files.length && <span className="sub">Для завершения этапа приложи результат проверки к текущему решению.</span>}
      <details>
        <summary>Версии решения · {versions.length} из {projectLimits.versions}</summary>
        <p>Профиль хранит последние {projectLimits.versions} версий этапа. Для каждой сохраняются запрос, заметки и приложения.</p>
        {versions.map(v=><details key={v.at}>
          <summary>{when(v.at)} · №{v.at}</summary>
          <Version version={v}/>
          <button className="link" onClick={()=>restore(v)}>Восстановить версию</button>
        </details>)}
      </details>
    </section>
  </>
}
