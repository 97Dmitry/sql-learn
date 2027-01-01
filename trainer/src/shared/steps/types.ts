import type {Node, SelectStmt} from 'libpg-query'
export type {Node, SelectStmt} from 'libpg-query'

// All public spans are half-open offsets in the editor's UTF-16 text.
// PostgreSQL's AST remains intact, including its original UTF-8 byte locations.
export type Span = {from: number; to: number; sql: string}
export type Relation = {schema?: string; name: string; columns: readonly {name: string}[]}
export type StepKind = 'cte'|'recursive'|'values'|'from'|'join'|'lateral'|'subquery'|'where'|
  'group'|'aggregate'|'having'|'window'|'frame'|'select'|'distinct'|'distinctOn'|
  'union'|'intersect'|'except'|'order'|'offset'|'limit'|'fetch'|'lock'|'into'
export type Step = Span & {
  id: number
  scope: number
  kind: StepKind
  title: string
  explanation: string
  expression?: Node
  target?: number
  dependency?: number
  side?: 'right'|'pairs'
}
export type Source = Span & {
  kind: 'relation'|'cte'|'subquery'|'function'|'join'
  name: string
  alias: string
  lateral: boolean
  scope?: number
  columns?: string[]
}
export type Scope = Span & {
  id: number
  statement: number
  parent?: number
  kind: 'query'|'cte'|'branch'|'subquery'|'lateral'
  label: string
  depends: number[]
  sources: Source[]
  output?: string[]
  correlated: string[]
  ast: SelectStmt
}
export type Statement = Span & {kind: string; scope?: number; ast: Node}
export type Analysis = {
  sql: string
  version: number
  scopes: Scope[]
  steps: Step[]
  statements: Statement[]
  error?: {message: string; from: number; to: number}
}
