import {useSyncExternalStore} from 'react'
import {download} from '../../shared/lib'
import {requiredContext} from '../../shared/react'
import type {Profile} from './model/profile'
import type {Progress} from './model/progress'

export {projectLimits, updateProject, reconcileLearning, type LearningCatalog, type Learning, type LearningGoal,
  type ProjectWork, type ProjectDraft, type ProjectVersion, type ProjectEvidence, type ProjectAction} from './model/learning'
export {initial, passed, score, type StudyEvent, type Evidence, type Assessment, type Profile, type Settings, type Verdict, type Version, type Work} from './model/profile'
export {credits, detachCleared, removeUnit} from './model/retakes'
export {Progress, type Snapshot} from './model/progress'

export const [ProgressProvider, useStore] = requiredContext<Progress>('Progress')

export function useProgress() {
  const store = useStore()
  return useSyncExternalStore(store.subscribe, store.state)
}

export function backup(profile: Profile) {
  download(`SQL-Learn-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(profile), 'application/json')
}
