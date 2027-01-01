import type {Grid} from '../sql'
import type {StepKind} from './types'

export type TraceRow = {
  id: string
  parents: string[]
  truth?: 'TRUE'|'FALSE'|'NULL'
  reason?: string
  excludedBy?: number[]
  frame?: string[]
  iteration?: number
}
export type TraceStep = {step:number; grid:Grid; rows:TraceRow[]; omitted:number; lowerBound?:boolean}
export type TraceSource = {
  id:number
  kind:StepKind
  from:number[]
  all?:boolean
  offset?:number
  pairs?:number
  candidate?:boolean
  bounded?:boolean
  nested?:number[]
  context?:number
}
export type TraceQuery = {sql:string; steps:number[]; sources:TraceSource[]}
export type TracePlan = TraceQuery | {reason:string}
