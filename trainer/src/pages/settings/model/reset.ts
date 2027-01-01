import type {Exercise} from '../../../entities/course'
import {detachCleared, type Profile} from '../../../entities/profile'

export type Scope = 'task'|'practice'|'lesson'|'module'|'all'

export function resetProgress(profile: Profile, item: Exercise, scope: Scope): Profile {
  return detachCleared(cleared(profile, item, scope))
}

function cleared(p: Profile, item: Exercise, scope: Scope): Profile {
  if (scope === 'all') return {...p, current: 'warmup', tasks: {}, learning:undefined, read: {}, practices: {}}
  const result = {...p, tasks: {...p.tasks}, read: {...p.read}, practices: {...p.practices}}
  if (scope === 'task') {
    delete result.tasks[item.task.id]
    if (item.task.id !== 'warmup') delete result.practices[item.practice.id]
    return result
  }
  const lessons = scope === 'module' ? item.module.lessons : [item.lesson]
  for (const lesson of lessons) {
    if (scope !== 'practice') {
      for (const path of lesson.chapters) delete result.read[path]
      if (lesson.id === '01.01') delete result.tasks.warmup
    }
    for (const practice of scope === 'practice' ? [item.practice] : lesson.practices) {
      for (const t of practice.tasks) delete result.tasks[t.id]
      delete result.practices[practice.id]
    }
  }
  return result
}
