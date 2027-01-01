// Common to the browser worker and Docker sessions. Values stay in PostgreSQL
// text format until the consumer explicitly interprets them.
export type Column = {name: string; type: string; nullable: boolean; key?: boolean; ref?: string}
export type Table = {name: string; columns: Column[]; count: number | null; schema?: string}
export type Cell = string | null
export type Grid = {
  number: number
  columns: {name: string; type: string}[]
  rows: Cell[][]
  count: number
  command: string
  clipped: boolean
}
export type SqlError = {message: string; code?: string; hint?: string; detail?: string; position?: number}
export type Answer = {
  grids: Grid[]; elapsed: number; notices: string[]; error?: SqlError; tables?: Table[]
}
export type Fragment = {sql: string; offset: number; partial: boolean}
export type Run = Fragment & {
  id: string; code: string; answer: Answer; sandbox: boolean; source: string
}

// The browser shares one text budget across grids. Reference results must
// fit the same limits, including the UTF-16 length of non-ASCII values.
export function limitRows(input: Cell[][], budget = 1_000_000, columns?:Grid['columns']) {
  // A JSON plan is a single document. Keep the aggregate budget intact
  // while allowing this cell to exceed the ordinary preview size.
  const plan = columns?.length===1 && columns[0].name==='QUERY PLAN' && columns[0].type==='json'
  const rows: Cell[][] = []
  let clipped = false
  for (const row of input) {
    if (budget <= 0 || rows.length >= 500) break
    rows.push(row.map(v => {
      if (v === null) return v
      const s = String(v)
      const max = Math.max(0, plan ? budget : Math.min(16384, budget))
      budget -= s.length + 1
      if (s.length <= max) return s
      clipped = true
      return s.slice(0, max) + '…'
    }))
  }
  return {rows, clipped: clipped || rows.length < input.length, budget}
}

// PostgreSQL counts Unicode code points from one. CodeMirror uses UTF-16
// offsets from zero. Include the start of the selection as well.
export function problemFor(run?: Run) {
  const error = run?.answer.error
  if (!run || !error?.position) return
  return {...error, offset: run.offset + Array.from(run.sql).slice(0, error.position - 1).join('').length}
}

export const identifier = (s: string) => /^[a-z_][\da-z_]*$/.test(s) ? s : `"${s.replaceAll('"', '""')}"`
export const shortType = (type: string) => type.replace('timestamp with time zone', 'timestamptz')
  .replace('timestamp without time zone', 'timestamp').replace('character varying', 'varchar')
export const tableName = (table: Table) => `${table.schema ?? 'academy'}.${table.name}`
