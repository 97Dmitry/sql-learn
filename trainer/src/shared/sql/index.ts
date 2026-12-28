// Common to the browser worker and Docker sessions. Values stay in PostgreSQL
// text format until the consumer explicitly interprets them.
export type Column = {name: string; type: string; nullable: boolean; key?: boolean; ref?: string}
export type Table = {name: string; columns: Column[]; count: number | null; schema?: string}
export type Cell = string | null
export type Grid = {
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
  id: string; code: string; answer: Answer; sandbox: boolean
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
