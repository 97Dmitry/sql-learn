import type {Grid} from '../sql'
import type {Analysis} from './types'
import {unpack} from './traceRows'
import {compileTrace} from './tracePlan'

import type {TracePlan, TraceQuery, TraceStep} from './traceTypes'
export type * from './traceTypes'

export function planTrace(analysis:Analysis, statement = 0): TracePlan {
  try {
    return compileTrace(analysis,statement)
  } catch (error) {
    return {reason:error instanceof Error ? error.message : 'Не удалось подготовить промежуточные таблицы.'}
  }
}

export function decodeTrace(plan:TraceQuery, grid:Grid):TraceStep[] {
  return unpack(plan,grid)
}
