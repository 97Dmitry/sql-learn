import {parseSync} from 'libpg-query'
import {deparseSync} from 'pgsql-deparser'
import type {CommonTableExpr, WindowDef} from 'libpg-query'
import type {Node, Step, SelectStmt} from './types'

type Print = (n:Node) => string

// The trace can project a window before the original WINDOW clause exists.
// Inline its inherited partition and order. Only OVER name inherits a frame.
function frameDefinition(stmt: SelectStmt, over: WindowDef): WindowDef {
  const definitions = new Map<string, WindowDef>()
  for (const n of stmt.windowClause ?? []) {
    if ('WindowDef' in n && n.WindowDef.name) definitions.set(n.WindowDef.name, n.WindowDef)
  }
  const seen = new Set<string>()
  function lookup(name: string): WindowDef {
    const def = definitions.get(name)
    if (!def || seen.has(name)) throw Error('Проверь объявление окна «' + name + '».')
    seen.add(name)
    return def
  }
  const def = over.name ? lookup(over.name) : over
  let {partitionClause, orderClause} = def
  let parent = def.refname
  while (parent) {
    const base = lookup(parent)
    partitionClause ??= base.partitionClause
    orderClause ??= base.orderClause
    parent = base.refname
  }
  return {...def, name:undefined, refname:undefined, partitionClause, orderClause}
}

export function windowFrame(step: Step, stmt: SelectStmt, idSQL: string, print:Print = deparseSync): string {
  const n = step.expression
  const over = n && ('FuncCall' in n ? n.FuncCall.over
    : 'JsonArrayAgg' in n ? n.JsonArrayAgg.constructor?.over
      : 'JsonObjectAgg' in n ? n.JsonObjectAgg.constructor?.over : undefined)
  if (!over) throw Error('Не удалось определить границы окна.')
  const frame = print({WindowDef:frameDefinition(stmt, over)})
  return `COALESCE(pg_catalog.array_agg((${idSQL})::text) OVER ${frame}, ARRAY[]::text[])`
}

const ident = (name:string) => '"' + name.replaceAll('"', '""') + '"'

function nameOf(n?:Node): string | undefined {
  if (!n) return
  if ('String' in n) return n.String.sval
  if ('ResTarget' in n) return n.ResTarget.name ?? nameOf(n.ResTarget.val)
  if ('ColumnRef' in n) return nameOf(n.ColumnRef.fields?.at(-1))
  if ('FuncCall' in n) return nameOf(n.FuncCall.funcname?.at(-1))
  if ('TypeCast' in n) return nameOf(n.TypeCast.arg) ?? nameOf(n.TypeCast.typeName?.names?.at(-1))
}

function columns(cte:CommonTableExpr, first:SelectStmt) {
  while (first.larg) first = first.larg
  const values = first.valuesLists?.[0]
  const fields = values && 'List' in values ? values.List.items?.map((_,i) => 'column'+(i+1))
    : first.targetList?.map(nameOf)
  const names = cte.aliascolnames?.map(nameOf) ?? []
  if (fields) names.push(...fields.slice(names.length))
  return names.map(n => n ?? '?column?')
}

function modifiers(cte:CommonTableExpr, print:Print) {
  if (!cte.cycle_clause && !cte.search_clause) return ''
  // The deparser emits SEARCH and CYCLE only as part of a complete CTE.
  const core = print({CommonTableExpr:{...cte, search_clause:undefined, cycle_clause:undefined}})
  const sql = print({CommonTableExpr:cte})
  if (!sql.startsWith(core)) throw Error('Не удалось восстановить условия обхода.')
  return sql.slice(core.length)
}

// UNION compares just the user columns, never the debugging path. At each
// iteration every candidate receives the same set of previously accepted
// records. DISTINCT ON also removes duplicates in the current frontier.
// PostgreSQL record equality handles NULL fields like UNION.
function distinctTerms(anchor:string, next:string, names:string) {
  const row = `ROW(${names})`
  const seen = `pg_catalog.array_agg(${row}) OVER ()`
  return `SELECT a.*, ARRAY[pg_catalog.row_number() OVER ()] AS __slr_path, ${seen} AS __slr_seen
    FROM (SELECT DISTINCT * FROM (${anchor}) AS initial(${names})) a
    UNION ALL
    SELECT ${names}, __slr_path || pg_catalog.row_number() OVER (), __slr_seen || ${seen}
    FROM (
      SELECT DISTINCT ON (${names}) *
      FROM (${next}) candidates(${names}, __slr_path, __slr_seen)
      WHERE NOT (${row} = ANY (__slr_seen))
      ORDER BY ${names}, __slr_path
    ) accepted`
}

function targets(sql:string): Node[] {
  const parsed = parseSync('SELECT ' + sql).stmts?.[0]?.stmt
  if (!parsed || !('SelectStmt' in parsed)) throw Error('Не удалось определить путь строки.')
  return parsed.SelectStmt.targetList ?? []
}

type WorkingTable = {alias:string; fields:string[]}

// Follow the recursive reference through joins and nested FROM queries.
// Project the hidden path once at each boundary, keeping it out of SELECT *.
function workingTable(stmt:SelectStmt, name:string, fields:string[], distinct:boolean): WorkingTable | undefined {
  function locate(n:Node): WorkingTable | undefined {
    if ('JoinExpr' in n) {
      for (const side of [n.JoinExpr.larg, n.JoinExpr.rarg]) {
        const ref = side && locate(side)
        if (ref) return ref
      }
    }
    const source = 'RangeVar' in n ? n.RangeVar : 'RangeSubselect' in n ? n.RangeSubselect : undefined
    if (!source) return
    const sub = 'subquery' in source && source.subquery
    const output = fields.slice()
    if (sub && 'SelectStmt' in sub) {
      const inner = sub.SelectStmt
      const parent = workingTable(inner, name, fields, distinct)
      if (!parent) return
      output.splice(0, output.length, ...columns({}, inner))
      const columnsSQL = ident(parent.alias) + '.__slr_path'
        + (distinct ? ', ' + ident(parent.alias) + '.__slr_seen' : '')
      inner.targetList = [...inner.targetList ?? [], ...targets(columnsSQL)]
      source.alias ??= {aliasname:'__slr_nested'}
    } else if (!('relname' in source) || source.relname !== name || source.schemaname) return
    source.alias?.colnames?.forEach((value,i) => { output[i] = nameOf(value) ?? output[i] })
    return {alias:source.alias?.aliasname ?? name, fields:output}
  }
  const ref = stmt.fromClause?.map(locate).find(Boolean)
  if (!ref) return
  stmt.targetList = stmt.targetList?.flatMap(t => {
    const value = 'ResTarget' in t && t.ResTarget.val
    const path = value && 'ColumnRef' in value && value.ColumnRef.fields
    const last = path && path.at(-1)
    if (!path || !last || !('A_Star' in last)) return [t]
    if (path.length > 1 && nameOf(path.at(-2)) !== ref.alias) return [t]
    return targets(ref.fields.map(f => ident(ref.alias) + '.' + ident(f)).join(', '))
  })
  return ref
}

function pathExpression(stmt:SelectStmt, alias:string, all:boolean, distinct:boolean, nativePaths:string[], print:Print) {
  const prefix = ident(alias) + '.'
  const path = prefix + '__slr_path'
  if (distinct) return path + ', ' + prefix + '__slr_seen'
  const selectDistinct = stmt.distinctClause?.some(item => !Object.keys(item).length)
  if (!selectDistinct && all) {
    return path + ' || pg_catalog.row_number() OVER ()'
  }
  // With SEARCH or CYCLE PostgreSQL includes generated columns in UNION
  // equality. Let the server do that comparison. Equal candidates must get
  // the same path even when two parents propose the same row at this depth.
  const key = (stmt.targetList ?? []).map(t => {
    if (!('ResTarget' in t) || !t.ResTarget.val) throw Error('Проверь столбцы рекурсивного запроса.')
    return '(' + print(t.ResTarget.val) + ')'
  })
  key.push(...nativePaths)
  const order = key.join(', ')
  return `pg_catalog.min(${path}) OVER (PARTITION BY ${order}) || pg_catalog.dense_rank() OVER (ORDER BY ${order})`
}

export function recursiveRows(cte:CommonTableExpr, fullWith:string, print:Print = deparseSync): string | undefined {
  const ast = cte.ctequery && 'SelectStmt' in cte.ctequery && cte.ctequery.SelectStmt
  const name = cte.ctename
  if (!name || !ast || ast.op !== 'SETOP_UNION' || !ast.larg || !ast.rarg) return
  const fields = columns(cte, ast.larg)
  const extra = [cte.search_clause?.search_seq_column, cte.cycle_clause?.cycle_mark_column,
    cte.cycle_clause?.cycle_path_column].filter((x):x is string => !!x)
  if (!fields.length || fields.some(n => n.startsWith('__slr_'))) return
  const names = fields.map(ident).join(', ')
  const projection = [...fields, ...extra].map(ident).join(', ')
  const anchor = print({SelectStmt:ast.larg})
  const distinct = !ast.all && !extra.length
  const recursive = structuredClone(ast.rarg)
  const ref = workingTable(recursive, name, fields, distinct)
  if (!ref) return
  // Native DFS and CYCLE paths participate in UNION equality. Project them
  // explicitly so their use as window keys does not add resjunk columns
  // in the slots reserved for PostgreSQL's own SEARCH / CYCLE rewrite.
  const nativePaths = !ast.all ? [
    !cte.search_clause?.search_breadth_first && cte.search_clause?.search_seq_column,
    cte.cycle_clause?.cycle_path_column,
  ].filter((n):n is string => !!n).map(n => ident(ref.alias) + '.' + ident(n)) : []
  const pathSQL = pathExpression(recursive, ref.alias, !!ast.all, distinct, nativePaths, print)
  const hidden = targets([pathSQL, ...nativePaths].join(', '))
  recursive.targetList = [...recursive.targetList ?? [], ...hidden]
  const next = print({SelectStmt:recursive})
  let terms: string
  if (distinct) terms = distinctTerms(anchor, next, names)
  else {
    const initial = ast.all ? anchor : `SELECT DISTINCT * FROM (${anchor}) seed`
    const keys = nativePaths.map((_,i) => ', NULL::record[] AS __slr_key' + i).join('')
    terms = `SELECT a.*, ARRAY[pg_catalog.row_number() OVER ()] AS __slr_path${keys}
      FROM (${initial}) a
      UNION ${ast.all ? 'ALL' : ''}
      (${next})`
  }
  if (ast.withClause) terms = print({WithClause:ast.withClause}) + ' ' + terms
  const path = '__slr_path'
  const depth = 'pg_catalog.cardinality(__slr_path) - 1'
  return `${fullWith} SELECT * FROM (
    WITH RECURSIVE ${ident(name)}(${names}) AS (${terms})${modifiers(cte, print)}
    SELECT ${projection}, pg_catalog.array_to_string(${path}, '.') AS __slr_rid,
      CASE WHEN ${depth} > 0 THEN pg_catalog.array_to_string(${path}[:${depth}], '.') END AS __slr_parent,
      ${depth} AS __slr_depth
    FROM ${ident(name)} LIMIT 501
  ) __slr_trace`
}
