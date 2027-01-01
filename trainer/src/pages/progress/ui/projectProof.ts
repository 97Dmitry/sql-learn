import type {Project, ProjectMetric} from '../../../entities/course'
import type {ProjectAction, ProjectEvidence, ProjectWork} from '../../../entities/profile'
import {parsePlan} from '../../../features/results'
import {readProtocol} from '../../../shared/transactions'

export type UpdateProject = (action: ProjectAction) => boolean

export const kinds = {
  observation:'Результат запроса', check:'Сверка', diagram:'Схема базы', comparison:'Сравнение запросов',
  variant:'Вариант данных', steps:'Шаги запроса', plan:'План из редактора', postgres:'План PostgreSQL с сервера', journal:'Журнал транзакций',
}

export function evidence(kind: ProjectEvidence['kind'], text: string) {
  if (!text.trim()) throw Error('Введи текст или выбери файл.')
  if (kind === 'journal') readProtocol(text)
  if (kind === 'plan' || kind === 'postgres') {
    const plan = parsePlan({raw:text,source:'Проект'})
    if (plan.error) throw Error(plan.error)
  }
  return {kind,text}
}

export function correct(metric:ProjectMetric, input:string) {
  const clean = (s:string) => s.trim().replaceAll('−','-').replaceAll(',','.').replace(/\s+/gu,'').toLowerCase()
  const parts = (s:string) => /^([+-]?\d+(?:\.\d+)?)(.*)$/u.exec(clean(s))
  const value = parts(input)
  const expected = parts(metric.sample.expected)
  if (!value || !expected) return clean(input) === clean(metric.sample.expected)
  return value[2]===expected[2] && Number(value[1])===Number(expected[1])
}

// Inspect the latest submitted versions only. These checks verify the
// records the student supplied, not the authenticity of an external server.
export function missingProof(project:Project, work?:ProjectWork) {
  const files = project.stages.flatMap(stage => {
    const task = work?.tasks[stage.id]
    return task?.done ? task.versions[0].evidence : []
  })
  if (project.environment==='postgres') {
    const measured = files.some(file => file.kind==='postgres' &&
      parsePlan({raw:file.text,source:'Проект'}).nodes.some(node => Number(node.fields['Actual Loops'])>0))
    if (!measured) return 'Приложи к этапу план PostgreSQL в формате JSON с фактическими измерениями. Укажи версию сервера и объём данных в заметках.'
  }
  if (project.environment==='sessions') {
    for (const file of files) {
      if (file.kind!=='journal') continue
      try {
        const {source,events} = readProtocol(file.text)
        if (source==='sandbox') continue
        if (!['A','B'].every(slot => events.some(e => e.slot===slot && e.kind==='finish' && e.pid))) continue
        if (!project.waiting_graph) return
        const graphs = events.filter(e => e.snapshot)
        const wait = graphs.findIndex(e => e.snapshot!.some(p => p.blockers.length>0))
        if (wait>=0 && graphs.slice(wait+1).some(e =>
          graphs[wait].snapshot!.every(p => e.snapshot!.some(after => after.pid===p.pid && !after.blockers.length)))) return
      } catch { /* An old or damaged attachment cannot confirm a session. */ }
    }
    return 'Приложи к этапу журнал из Docker или psql с ответами сеансов A и B.' +
      (project.waiting_graph ? ' Включи снимки во время ожидания и после снятия блокировки.' : '')
  }
}
