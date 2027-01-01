import type {Learning} from './learning'
import {example, type Unit} from '../../course/@x/profile'

export type Settings = {
  theme: 'light' | 'dark' | 'system'; fontSize: number; wrap: boolean; suggest: boolean; indent: 2 | 4
  model: string; effort: string
  completionCounts?: Record<string, number>
}
export type Verdict = {
  model?: string; effort?: string
  feedback: string; next: string; blockers: string[]; scores: number[]
  items: {id: string; status: 'ok' | 'revise' | 'unclear'; note: string}[]
}
export type Version = {
  at: number; code: string; kind: 'save'|'run'|'error'|'review'|'restore'|'reset'|'match'|'mismatch'
  summary?: string; review?: Verdict
}
export type Assessment = {at: number; review: Verdict; answers: Record<string, string>}
export type Evidence = {
  part: number; input: number; skill: string; version: string; answer: string; query: string; at: number
  status: 'match' | 'mismatch' | 'error' | 'observed' | 'manual'
  detail: string; separate?: boolean; notes?: string[]
}
type StudyBase = {at:number; answer:string; detail:string; code?:string; separate?:boolean}
export type StudyEvent = StudyBase & (
  {kind:'independent'|'difficult'|'assisted'; interval:1|3|7; due:number} |
  {kind:'trial'; input:number; part:number; result:Evidence['status']; version:string; query:string} |
  {kind:'prediction'|'observation'|'comparison'|'revision'}
) & {interval?:1|3|7; due?:number; input?:number; part?:number; result?:Evidence['status']; version?:string; query?:string}
export type Work = {study?: StudyEvent[]; evidence?: Evidence[]; code: string; star: boolean; done: boolean; updated: number; history: Version[]}
export type Profile = {
  format: 2; current: string; settings: Settings; read: Record<string, boolean>
  tasks: Record<string, Work>; practices: Record<string, Assessment[]>
  units?: Unit[]
  learning?: Learning
}

export const score = (v: Verdict) => v.scores.reduce((s, n) => s + n, 0)
export const passed = (v: Verdict) => score(v) >= 70 && !v.blockers.length && !v.items.some(i => i.status === 'unclear')
export const initial = (id: string) => id === 'warmup' ? example : ''
export const blank = (id: string): Work => ({code: initial(id), star: false, done: false, updated: 0, history: []})
