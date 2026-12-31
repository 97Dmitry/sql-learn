import type {Cell, Grid} from '../../../shared/sql'

// Indices refer to the original grids, including after grouping duplicate rows.
type Group = {left: number[]; right: number[]}
export type RowChange = Group & {fields: number[]; ambiguous: boolean}
type Match = {left: number; right: number}

function groupRows(left: Grid, right: Grid, keys: number[], subset?: Group) {
  const groups = new Map<string, Group>()
  function collect(side: keyof Group, rows: Cell[][]) {
    function add(index: number) {
      const row = rows[index]
      // The wire representation is exact. Encoding the tuple preserves cell
      // boundaries, SQL NULLs, decimal scale and integers above 2^53.
      const id = JSON.stringify(keys.length ? keys.map(k => row[k]) : row)
      let group = groups.get(id)
      if (!group) groups.set(id, group = {left: [], right: []})
      group[side].push(index)
    }
    if (subset) subset[side].forEach(add)
    else rows.forEach((_, i) => add(i))
  }
  collect('left', left.rows)
  collect('right', right.rows)
  return groups.values()
}

function compareRows(left: Grid, right: Grid, keys: number[]) {
  const changes: RowChange[] = []
  const unchangedDuplicates: RowChange[] = []
  const matches: Match[] = []
  let added = 0, removed = 0, edited = 0, ambiguous = 0

  function compareGroup(group: Group, duplicate: boolean) {
    const a = group.left, b = group.right
    // Occurrence i matches occurrence i of the same row. Only a unique
    // user-selected key can establish identity across a change of values.
    for (let i = 0; i < Math.min(a.length, b.length); i++) matches.push({left: a[i], right: b[i]})
    const fields: number[] = []
    if (keys.length && !duplicate && a.length && b.length) {
      left.rows[a[0]].forEach((value, i) => {
        if (value !== right.rows[b[0]][i]) fields.push(i)
      })
    }
    if (fields.length) edited++
    added += Math.max(0, b.length - a.length)
    removed += Math.max(0, a.length - b.length)
    if (fields.length || a.length !== b.length) changes.push({...group, fields, ambiguous: duplicate})
    else if (duplicate) unchangedDuplicates.push({...group, fields, ambiguous: true})
  }

  for (const group of groupRows(left, right, keys)) {
    if (keys.length && (group.left.length > 1 || group.right.length > 1)) {
      ambiguous++
      for (const row of groupRows(left, right, [], group)) compareGroup(row, true)
    } else compareGroup(group, false)
  }

  // Compare the relative order of matched occurrences only. Inserting a row
  // ahead of all the others doesn't mean those rows have been reordered.
  matches.sort((a, b) => a.left - b.left)
  const byRight = [...matches].sort((a, b) => a.right - b.right)
  const moved = matches.filter((pair, i) => pair !== byRight[i])
  // Keep the first discrepancy on the first page even with many duplicate keys.
  return {changes: changes.concat(unchangedDuplicates), added, removed, edited, ambiguous, moved, matched: matches.length}
}

function incomplete(grid: Grid) {
  return grid.clipped || grid.count !== grid.rows.length || grid.rows.some(row => row.length !== grid.columns.length)
}

export function compareGrids(left: Grid, right: Grid, keys: number[] = []) {
  const a = left.columns, b = right.columns
  const columns: number[] = []
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i]?.name !== b[i]?.name || a[i]?.type !== b[i]?.type) columns.push(i)
  }
  const reason = !a.length || !b.length ? 'no-table' :
    incomplete(left) || incomplete(right) ? 'incomplete' :
    a.length !== b.length ? 'width' :
    columns.some(i => a[i].type !== b[i].type) ? 'types' : undefined
  return {columns, reason, rows: reason ? undefined : compareRows(left, right, keys)} as const
}
