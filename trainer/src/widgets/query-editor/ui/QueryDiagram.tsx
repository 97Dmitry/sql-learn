import {useRef} from 'react'
import {PlanButton} from './QueryPlan'
import {StepsButton} from './Steps'
import {Diagram} from '../../../features/diagram'
import {Editor, type EditorHandle as Handle} from '../../../features/editor'
import type {EditorContext} from '../model/session'

export function QueryDiagram({context, value, edit, close}: {
  context: EditorContext; value: string; edit: (sql: string) => void; close: () => void
}) {
  const {session, ...editor} = context
  const ref = useRef<Handle>(null)
  return <Diagram sql={value} related={context.related} source={session.source}
    execute={session.query} cancel={session.cancel} onClose={close}
    editor={<><PlanButton label="План в диаграмме" context={context} editor={ref} value={value}/><StepsButton label="Шаги в диаграмме" context={context} editor={ref} value={value}/><Editor {...editor} ref={ref} label="SQL-запрос" value={value} onChange={edit}
        onRun={() => editor.onNotice('Чтобы выполнить запрос, закрой диаграмму и нажми Ctrl+Enter.')}
        onSave={() => editor.onNotice('Правки сразу попадают в исходный редактор.')}/></>}/>
}
