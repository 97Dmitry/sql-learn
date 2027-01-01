import {unitPath, type Unit} from '../../course/@x/profile'
import {passed, type Profile} from './profile'

// A remediated practice gets one credit, even after several failed retakes.
// Never mutate the original grade or mark old answers correct.
export function credits(profile: Profile) {
  const wins = new Map<string, string>()
  for (const [id, attempts] of Object.entries(profile.practices)) {
    const current = attempts.find(a => Object.entries(a.answers).every(([k,s]) => profile.tasks[k]?.code === s))
    if (current && passed(current.review)) wins.set(id, id)
  }
  for (const u of [...profile.units ?? []].reverse()) {
    if (!u.from || !profile.practices[u.from]?.some(a => a.at === u.attemptAt)) continue
    const source = wins.get(u.id + '.01')
    if (source && !wins.has(u.from)) wins.set(u.from,source)
  }
  return wins
}

export function removeUnit(profile: Profile, id: string): Profile {
  const tasks = {...profile.tasks}, practices = {...profile.practices}, read = {...profile.read}
  for (const t of Object.keys(tasks)) if (t.startsWith(id+'.')) delete tasks[t]
  for (const key of Object.keys(read)) if (key.startsWith(unitPath(id))) delete read[key]
  delete practices[id+'.01']
  const units = profile.units?.filter(u => u.id !== id)
  for (const [key, attempts] of Object.entries(practices)) {
    practices[key] = attempts.filter((a,i) => i < 5 || units?.some(u => u.from === key && u.attemptAt === a.at))
  }
  const goal = profile.learning?.goal
  const removed = goal?.kind === 'skill' && goal.id.startsWith(id + '.') ||
    goal?.kind === 'module' && goal.id === 'P' && !units?.length
  const learning = removed ? {...profile.learning,goal:undefined} : profile.learning
  return {...profile, practices, tasks, read, units, learning,
    current: profile.current.startsWith(id+'.') ? 'warmup' : profile.current}
}

// A reset removes the original score and its links. Keep the actual lesson
// available as independent material (including any subsequent, still valid work).
export function detachCleared(profile: Profile): Profile {
  if (!profile.units?.length) return profile
  const units = profile.units.map((u): Unit => {
    if (!u.from || profile.practices[u.from]?.some(a => a.at === u.attemptAt)) return u
    return {id: u.id, created: u.created, kind: 'lesson', model: u.model, effort: u.effort, score: 0,
      content: {...u.content, tasks: u.content.tasks.map(t => ({...t, targets: []}))}}
  })
  return {...profile, units}
}
