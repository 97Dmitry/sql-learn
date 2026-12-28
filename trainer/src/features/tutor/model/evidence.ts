import {bytes} from '../../../shared/lib'
import type {Run} from '../../../shared/sql'

// Optional evidence for a single review. Never send partial executions or
// multiple result sets to the tutor.
export function outputFor(run?: Run) {
  if (!run || run.partial) return ''
  const {error, grids} = run.answer
  const grid = grids.at(-1)
  if (!error && !grid) return ''
  const result = JSON.stringify(error ?? {
    command: grid!.command, count: grid!.count, columns: grid!.columns, sample: grid!.rows.slice(0, 8),
  })
  return bytes(result) <= 8192 ? result : Array.from(result).slice(0, 2000).join('') + '…'
}
