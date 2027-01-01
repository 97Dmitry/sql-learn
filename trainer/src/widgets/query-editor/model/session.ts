import type {ComponentProps} from 'react'
import {useDatabase, useDatabaseStatus} from '../../../entities/database'
import type {Editor} from '../../../features/editor'
import type {Answer} from '../../../shared/sql'
import {useFeedback} from '../../../shared/ui'

export type Session = {
  events?: boolean
  server?: string
  source: string
  ready: boolean
  sandbox: boolean
  query: (sql: string) => Promise<(Answer & {source: string}) | undefined>
  cancel: () => void
}

export type EditorContext = Pick<ComponentProps<typeof Editor>, 'settings'|'tables'|'related'|'signatures'|'onNotice'> & {
  session: Session
}

export function useBrowserSession(): Session {
  const db = useDatabase()
  const {phase,info} = useDatabaseStatus()
  const {confirm} = useFeedback()
  const {source, sandbox} = db
  return {
    source, sandbox, server:info?.version, ready: phase === 'ready',
    async query(sql) {
      if (db.source !== source) throw new Error('Сеанс завершён. Закрой это окно и открой его заново.')
      return {...await db.run(sql), source}
    },
    async cancel() {
      if (sandbox && !await confirm({title: 'Остановить запрос?', text: 'Тренажёр создаст песочницу заново. Ты потеряешь все изменения в базе. Текст запроса останется в редакторе.', accept: 'Остановить', danger: true})) return
      if (db.source === source && db.state().phase === 'busy') db.start()
    },
  }
}
