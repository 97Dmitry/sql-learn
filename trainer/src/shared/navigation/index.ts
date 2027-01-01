import {requiredContext} from '../react'

export type Page = 'work' | 'course' | 'reference' | 'progress'
export type Panel = 'tasks' | 'settings' | 'search' | 'database' | 'shortcuts' | 'reset' | 'codex' | 'lab'
export type Doc = {path: string; anchor: string}
export type Origin = {from: string; attemptAt: number}

export type StudyTarget = {
  view: 'map'|'prepare'|'daily'|'control'|'history'|'projects'|'route'
  project?:string; stage?:string
  lesson?:string; module?:string; task?:string; skill?:string; chapter?:string
}
export type Training = {title:string; items:{task:string; topics:string[]; reason:string}[]}

export type Navigation = {
  study: (target:StudyTarget) => void
  train: (plan:Training) => void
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
