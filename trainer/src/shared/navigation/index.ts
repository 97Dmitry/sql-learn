import {requiredContext} from '../react'

export type Page = 'work' | 'course' | 'reference' | 'progress'
export type Panel = 'tasks' | 'settings' | 'search' | 'database' | 'shortcuts' | 'reset' | 'codex' | 'lab'
export type Doc = {path: string; anchor: string}
export type Origin = {from: string; attemptAt: number}

export type Navigation = {
  navigate: (page: Page, moduleID?: string) => void
  panel: (panel: Panel | null) => void
  read: (path: string, anchor?: string) => void
  lookup: (word: string) => void
  experiment: (code: string) => void
  select: (id: string, tab?: 'task'|'check', attemptAt?: number) => void
  schema: (table: string) => void
  author: (source?: Origin) => void
}

export const [NavigationProvider, useNavigation] = requiredContext<Navigation>('Navigation')
