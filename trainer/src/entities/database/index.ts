import {useSyncExternalStore} from 'react'
import {requiredContext} from '../../shared/react'
import type {Database} from './model/database'

export const [DatabaseProvider, useDatabase] = requiredContext<Database>('Database')
export function useDatabaseStatus() {
  const db = useDatabase()
  return useSyncExternalStore(db.subscribe, db.state)
}

export {runIsolated} from './model/isolated'
export {Database, type DatabaseStatus} from './model/database'
export {callForm, reading, special, type Signature} from './model/sqlHelp'
