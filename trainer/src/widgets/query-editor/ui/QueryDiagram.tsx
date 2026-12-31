import {useRef} from 'react'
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
    editor={<Editor {...editor} ref={ref} label="SQL для подсветки" value={value} onChange={edit}
        onRun={() => editor.onNotice('Закрой диаграмму для запуска запроса. Подсветка работает без выполнения SQL.')}
        onSave={() => editor.onNotice('Правки уже переданы в открытый редактор.')}/>}/>
}
