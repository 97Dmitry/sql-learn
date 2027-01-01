import {parseSync} from 'libpg-query'
import {Deparser} from 'pgsql-deparser'
import type {Analysis, Node, Scope, SelectStmt, Step} from './types'
import type {TracePlan, TraceSource} from './traceTypes'
import {recursiveRows, windowFrame} from './traceAdvanced'
import {walk, nameOf} from './source'
import {counters, guardTrace, requireSafe} from './traceSafety'

const quote = (name:string) => '"' + name.replaceAll('"','""') + '"'
// Preserve two details lost by pgsql-deparser 18.5: GROUP BY DISTINCT
// and parentheses around a Boolean operand of IS NULL.
class Printer extends Deparser {
  override FuncCall(...[fn,context]:Parameters<Deparser['FuncCall']>) {
    // The grammar rewrites a multi-array UNNEST only in this spelling.
    const multi = nameOf(fn.funcname)[0] === 'unnest' && (fn.args?.length ?? 0) > 1
    if (!multi && fn.funcname?.length === 1 && fn.funcformat === 'COERCE_EXPLICIT_CALL') {
      return super.FuncCall({...fn,funcname:[{String:{sval:'pg_catalog'}}, ...fn.funcname]},context)
    }
    return super.FuncCall(fn,context)
  }
  override BoolExpr(...args:Parameters<Deparser['BoolExpr']>) {
    return '(' + super.BoolExpr(...args) + ')'
  }
  override SelectStmt(...[ast,context]:Parameters<Deparser['SelectStmt']>) {
    if (!ast.groupDistinct) return super.SelectStmt(ast,context)
    const scoped:typeof context = Object.create(context)
    scoped.clause = (k,items,separator) => context.clause(k === 'GROUP BY' ? 'GROUP BY DISTINCT' : k,items,separator)
    return super.SelectStmt(ast,scoped)
  }
}
const sql = (node:Node) => new Printer(node,{pretty:false}).deparseQuery()
const select = (ast:SelectStmt) => sql({SelectStmt:ast})
const withSQL = (scope:Scope) => scope.ast.withClause ? sql({WithClause:scope.ast.withClause}) : ''
const auxiliary = (step:Step) => !!step.side || ['cte','recursive','lateral','subquery'].includes(step.kind)
const name = (id:number) => '__slr_stage_' + id
const target = (field:string, alias?:string):Node => ({ResTarget:{
  name:alias, val:{ColumnRef:{fields:[{String:{sval:field}}]}},
}})
const star:Node = {ResTarget:{val:{ColumnRef:{fields:[{A_Star:{}}]}}}}

// Build each prefix of the join tree with its original ON/USING and aliases.
// At a LATERAL boundary only the sources already on the left are visible.
function prefix(list:Node[], end:Node, before = false):Node[] {
  function through(n:Node):Node[] | undefined {
    if (n === end) return before ? [] : [n]
    if ('JoinExpr' in n) {
      const left = through(n.JoinExpr.larg!)
      if (left) return left
      const right = through(n.JoinExpr.rarg!)
      if (right) return [n.JoinExpr.larg!,...right]
    }
  }
  for (let i=0;i<list.length;i++) {
    const found = through(list[i])
    if (found) return [...list.slice(0,i),...found]
  }
  return list
}

// Number occurrences before a join or filter, including duplicate VALUES.
// The additional fields travel inside the trace only. They are never used
// in DISTINCT, equality of set operands, or the user's final projection.
function numbered(nodes:Node[], scope:Scope, analysis:Analysis) {
  let system = false
  const whole = new Set<string>()
  walk(scope.ast,n => {
    const field = n.ColumnRef as {fields?:unknown[]} | undefined
    const name = nameOf(field?.fields)
    if (name.length === 1) whole.add(name[0])
    if (name.length >= 3 || ['tableoid','ctid','xmin','xmax','cmin','cmax'].includes(name.at(-1)!)) system = true
  })
  const keys:string[] = []
  const records = new Map<string,string>()
  function rewrite(node:Node):Node {
    if ('JoinExpr' in node && !node.JoinExpr.alias) {
      return {JoinExpr:{...node.JoinExpr,larg:rewrite(node.JoinExpr.larg!),rarg:rewrite(node.JoinExpr.rarg!)}}
    }
    const index = keys.length
    const field = '__slr_id_' + index
    const base = Object.values(node)[0] as {alias?:{aliasname?:string}; lateral?:boolean}
    const fn = 'RangeFunction' in node && node.RangeFunction.functions?.[0]
    const alias = base.alias?.aliasname ?? ('RangeVar' in node ? node.RangeVar.relname : undefined)
      ?? (fn && 'List' in fn ? sql(fn.List.items![0]).split('(')[0].split('.').at(-1) : undefined)
      ?? '__slr_rel_' + index
    const lateral = base.lateral || 'RangeFunction' in node && index > 0
    let extra = ''
    if ('RangeVar' in node) {
      const relation = node.RangeVar
      const info = scope.sources.find(s => s.alias === alias)
      // Direct references retain system columns and the functional
      // dependency PostgreSQL recognizes for a primary key in GROUP BY.
      if (info?.kind === 'relation' && (system || (whole.has(alias) || scope.ast.groupClause) &&
          !relation.relname?.startsWith('pg_') && relation.schemaname !== 'information_schema')) {
        const a = quote(alias)
        keys.push(a + ".tableoid::text||':'||pg_catalog.replace(" + a + ".ctid::text, ',', '_')")
        return node
      }
      if (info?.kind === 'cte') {
        const cte = analysis.scopes.flatMap(s => s.ast.withClause?.ctes ?? [])
          .find(c => 'CommonTableExpr' in c && c.CommonTableExpr.ctename === relation.relname)
        if (cte && 'CommonTableExpr' in cte) {
          const {cycle_clause,search_clause} = cte.CommonTableExpr
          for (const field of [search_clause?.search_seq_column,cycle_clause?.cycle_mark_column,cycle_clause?.cycle_path_column]) {
            if (field) extra += ', ' + quote(alias) + '.' + quote(field)
          }
        }
      }
    }
    if (whole.has(alias) && !('RangeFunction' in node)) {
      const field = '__slr_whole_' + index
      extra += ', ' + quote(alias) + ' AS ' + field
      records.set(alias,field)
    }
    const body = 'SELECT *' + extra + ', pg_catalog.row_number() OVER () AS ' + field + ' FROM ' + sql(node)
    const wrap = 'SELECT * FROM ' + (lateral ? 'LATERAL ' : '') + '(' + body + ') AS ' + quote(alias)
    const stmt = parseSync(wrap).stmts![0].stmt!
    if (!('SelectStmt' in stmt)) throw Error('Не удалось выделить источник данных.')
    keys.push(quote(alias) + '.' + field + '::text')
    return stmt.SelectStmt.fromClause![0]
  }
  const sources = nodes.map(rewrite)
  const key = keys.length ? "pg_catalog.array_to_string(ARRAY[" + keys.join(',') + "],'.','-')" : "'1'::text"
  // A reference to the original composite value must not include
  // occurrence numbers. Keep the SQL label of a bare table alias.
  function original<T extends Node|SelectStmt>(value:T):T {
    if (!records.size) return value
    const copy = structuredClone(value)
    walk(copy,n => {
      const field = n.ColumnRef as {fields:Node[]}|undefined
      const result = n.ResTarget as {name?:string;val?:Node}|undefined
      const ref = field ?? (result?.val && 'ColumnRef' in result.val && result.val.ColumnRef)
      if (!ref || ref.fields?.length !== 1) return
      const [alias] = nameOf(ref.fields)
      const name = records.get(alias)
      if (!name) return
      if (field) field.fields.push({String:{sval:name}})
      if (result && !result.name) result.name = alias
    })
    return copy
  }
  return {sources,key,original}
}

function links(analysis:Analysis, scope:Scope, step:Step, chain:Step[]) {
  const prev = step.kind === 'join' || step.kind === 'lateral' ? chain.findLast(s => s.id < step.id) : chain[chain.indexOf(step)-1]
  const last = (id:number) => analysis.steps.findLast(s => s.scope === id && !auxiliary(s))?.id
  const dep = step.dependency === undefined ? undefined : last(step.dependency)
  const source:TraceSource = {id:step.id, kind:step.kind, from:[]}
  if (['except','union','intersect'].includes(step.kind)) {
    source.all = !!scope.ast.all
    source.from = scope.depends.slice(0,2).map(last).filter((i):i is number => i !== undefined)
  } else {
    if (prev) source.from.push(prev.id)
    if (step.kind === 'join' && step.expression) {
      const e = step.expression
      const rhs = 'JoinExpr' in e ? e.JoinExpr.rarg : e
      const right = analysis.steps.find(s => s.expression === rhs && (s.side === 'right' || s.kind === 'lateral'))
      if (right) source.from.push(right.id)
      if (step.side === 'pairs') source.candidate = true
      else source.pairs = analysis.steps.find(s => s.side === 'pairs' && s.expression === e)?.id
    }
    if (dep !== undefined && dep < step.id) {
      const stored = analysis.steps.find(s => s.scope === scope.id && s.dependency === step.dependency &&
        (s.kind === 'cte' || s.kind === 'recursive' || s.kind === 'lateral') && s.id < step.id)
      if (source.from.length < 2) source.from.push(stored?.id ?? dep)
    }
  }
  const nested = new Set<number>()
  const block = scope.ast
  const inputs = step.kind === 'where' ? block.whereClause : step.kind === 'having' ? block.havingClause :
    step.kind === 'select' ? block.targetList : step.expression
  walk(inputs,n => {
    if (n.SubLink) {
      const used = analysis.steps.find(s => s.kind === 'subquery' && s.expression === n)
      if (used && used.id < step.id) nested.add(used.id)
    }
  })
  if (nested.size) source.nested = [...nested]
  return source
}

// Projection expressions after HAVING may be undefined for eliminated
// groups. Show group keys and just the aggregate being inspected instead.
function groups(ast:SelectStmt, step:Step) {
  const targets = new Map<string,Node>()
  function grouping(n:Node):Node {
    if ('GroupingSet' in n) return {GroupingSet:{...n.GroupingSet,content:n.GroupingSet.content?.map(grouping)}}
    if ('RowExpr' in n) return {RowExpr:{...n.RowExpr,args:n.RowExpr.args?.map(grouping)}}
    const pos = 'A_Const' in n && n.A_Const.ival?.ival
    const name = 'ColumnRef' in n && n.ColumnRef.fields?.length === 1 && nameOf(n.ColumnRef.fields)[0]
    const original = pos ? ast.targetList?.[pos-1] : name && ast.targetList?.find(t => 'ResTarget' in t && t.ResTarget.name === name)
    const field = original || {ResTarget:{val:n}}
    targets.set(sql(field),field)
    return pos && original && 'ResTarget' in original ? original.ResTarget.val! : n
  }
  const groupClause = ast.groupClause?.map(grouping)
  const targetList = [...targets.values()]
  if (step.kind === 'aggregate' && step.expression) {
    const original = step.target !== undefined ? ast.targetList?.[step.target] : undefined
    targetList.push(original && 'ResTarget' in original && original.ResTarget.val === step.expression ?
      original : {ResTarget:{val:step.expression}})
  } else targetList.push(target('__slr_size','Строк в группе'))
  return {groupClause,targetList}
}

function body(analysis:Analysis, scope:Scope, step:Step, chain:Step[], source:TraceSource) {
  const ast = scope.ast
  const {kind, expression} = step
  const index = chain.indexOf(step)
  const next = index < 0 ? undefined : chain[index+1]
  const done = (k:Step['kind']) => chain.slice(0,index+1).some(s => s.kind === k)
  const trimmed:SelectStmt = {...ast,withClause:undefined,
    sortClause:done('order') ? ast.sortClause : undefined,
    limitOffset:done('offset') ? ast.limitOffset : undefined,
    limitCount:done('fetch') || done('limit') ? ast.limitCount : undefined,
    limitOption:done('fetch') || done('limit') ? ast.limitOption : undefined,
    distinctClause:done('distinct') || done('distinctOn') ? ast.distinctClause : undefined,
  }
  if (kind === 'offset' && expression && 'A_Const' in expression) source.offset = expression.A_Const.ival?.ival ?? 0
  if (ast.valuesLists || ast.larg || trimmed.distinctClause && !done('distinctOn')) return select(trimmed)
  // Hidden occurrence columns inside a star expansion would shift the
  // numbers in ORDER BY. Keep PostgreSQL's native projection in this case.
  if (trimmed.sortClause?.some(item => 'SortBy' in item && item.SortBy.node &&
      'A_Const' in item.SortBy.node && item.SortBy.node.A_Const.ival) &&
      ast.targetList?.some(item => 'ResTarget' in item && item.ResTarget.val &&
        'ColumnRef' in item.ResTarget.val && item.ResTarget.val.ColumnRef.fields?.some(f => 'A_Star' in f))) {
    return select(trimmed)
  }
  const input = kind === 'from' || kind === 'join' || kind === 'lateral' || kind === 'where'
  const head = step.side === 'right' && expression ? [expression] : input && kind !== 'where' && expression ? prefix(ast.fromClause ?? [],expression) : ast.fromClause ?? []
  if (step.side === 'pairs' && expression && 'JoinExpr' in expression) {
    const join = expression.JoinExpr
    head[head.length-1] = {JoinExpr:{...join, alias:undefined, jointype:'JOIN_INNER' as typeof join.jointype,quals:undefined}}
  }
  const {sources,key,original} = numbered(head,scope,analysis)
  const grouped = !input && chain.some(step => ['group','aggregate','having'].includes(step.kind))
  const members = "pg_catalog.array_agg(" + key + ' ORDER BY ' + key + ')'
  const rid = grouped ? "pg_catalog.md5(COALESCE(pg_catalog.array_to_string(" + members + ",','),''))" : key
  const meta = ["'k'",rid]
  if (grouped) meta.push("'members'", '(' + members + ')[1:501]')
  if (kind === 'frame' || kind === 'window' && expression) {
    meta.push("'frame'",'(' + windowFrame(step,ast,rid,sql) + ')[1:501]')
  }
  const condition = next?.kind === 'where' ? ast.whereClause : next?.kind === 'having' ? ast.havingClause : undefined
  if (condition) meta.push("'truth'",'(' + sql(original(condition)) + ')')
  if (kind === 'join' && expression && 'JoinExpr' in expression && expression.JoinExpr.quals) {
    if (step.side === 'pairs') meta.push("'truth'",'(' + sql(expression.JoinExpr.quals) + ')')
    else if (!expression.JoinExpr.alias) meta.push("'joined'",'(' + sql(expression.JoinExpr.quals) + ')')
  }
  const q:SelectStmt = input ? {whereClause:kind === 'where' ? ast.whereClause : undefined} :
    {...trimmed,havingClause:done('having') ? ast.havingClause : undefined}
  q.fromClause = undefined
  if (kind === 'group' || kind === 'having' || kind === 'aggregate') Object.assign(q,groups(ast,step),{windowClause:undefined})
  q.targetList = [...(input ? sources.length ? [star] : [] : q.targetList ?? []),target('__slr_marker','__slr_meta')]
  const metadata = 'pg_catalog.json_build_object(' + meta.join(',') + ')'
  const traced = original(q)
  if (sources.length) traced.fromClause = sources
  return select(traced).replace('__slr_marker',() => metadata).replace('__slr_size','pg_catalog.count(*)')
}

function wrap(analysis:Analysis, scope:Scope, text:string, source:TraceSource) {
  // A subquery can refer past its immediate parent. Wrap intermediate
  // blocks with the same outer bindings as their dependent descendants.
  const bindings = new Set(scope.correlated)
  for (const nested of analysis.scopes) {
    if (!nested.correlated.length || nested.id === scope.id) continue
    let current = nested
    const hidden = new Set<string>()
    while (current.parent !== undefined && current.id !== scope.id) {
      current = analysis.scopes[current.parent]
      for (const s of current.sources) hidden.add(s.alias)
    }
    if (current.id === scope.id) for (const alias of nested.correlated) if (!hidden.has(alias)) bindings.add(alias)
  }
  let block = scope
  while (true) {
    const parent = block.parent === undefined ? undefined : analysis.scopes[block.parent]
    const local = withSQL(block)
    if (parent && local) text = local + ' SELECT * FROM (' + text + ') AS __slr_local'
    if (!parent) return text
    const owner = analysis.steps.find(s => s.scope === parent.id && s.dependency === block.id)
    for (const alias of block.correlated) bindings.add(alias)
    if (parent.sources.some(s => bindings.has(s.alias)) || block.kind === 'lateral') {
      for (const s of parent.sources) bindings.delete(s.alias)
      const outer = parent.ast.fromClause ?? []
      const visible = block.kind === 'lateral' && owner?.expression ? prefix(outer,owner.expression,true) : outer
      if (visible.length) {
        const {sources,key} = numbered(visible,parent,analysis)
        text = 'SELECT __slr_inner.*, ' + key + ' AS __slr_outer FROM ' +
          sources.map(sql).join(',') + ' CROSS JOIN LATERAL (' + text + ') AS __slr_inner'
        source.context = analysis.steps.findLast(s => s.scope === parent.id && (!owner || s.id < owner.id) &&
          ['join','from'].includes(s.kind))?.id
      }
    }
    block = parent
  }
}

// record_out retains PostgreSQL's wire representation for exact numerics,
// arrays, dates and booleans. row_to_json is only used for column names,
// including duplicate labels. Split the payload below the Grid cell budget.
function packet(id:number, equality:boolean) {
  const table = name(id)
  // Numeric equality ignores trailing zeros. Keep a separate list of the
  // numeric positions so that text such as '1.00' stays distinct from '1'.
  const payload = equality ? `ARRAY(SELECT j.ord FROM pg_catalog.json_each(pg_catalog.row_to_json(__slr_value))
    WITH ORDINALITY AS j(k,v,ord) WHERE pg_catalog.json_typeof(j.v)='number')::text || __slr_value::text` :
    '__slr_value::text'
  return `SELECT ${id} AS step, n, payload, CASE WHEN n=1 OR n IS NULL THEN
    (SELECT pg_catalog.json_agg(labels.key)::text FROM
      (SELECT r.* FROM (VALUES(0)) AS seed(v) LEFT JOIN ${table} AS r ON true LIMIT 1 OFFSET 0) AS h
      CROSS JOIN LATERAL pg_catalog.json_each(pg_catalog.row_to_json(h)) AS labels) END AS names
    FROM (SELECT pg_catalog.row_number() OVER () AS n, ${payload} AS payload FROM ${table} AS __slr_value) AS items
    RIGHT JOIN (VALUES(0)) AS seed(v) ON true`
}

function packageSQL(definitions:string[], sources:TraceSource[]) {
  const limit = Math.floor(400_000 / sources.length)
  const equality = new Set(sources.filter(s => ['union','except','intersect','distinct','order','offset','limit','fetch'].includes(s.kind))
    .flatMap(s => [s.id,...s.from]))
  return definitions.join(',\n') + `,
  __slr_all AS (${sources.map(s => packet(s.id,equality.has(s.id))).join('\n UNION ALL\n')}),
  __slr_ranked AS (SELECT *, pg_catalog.sum(pg_catalog.length(pg_catalog.to_json(payload)::text)+1)
    OVER (PARTITION BY step ORDER BY n) AS used FROM __slr_all),
  __slr_packed AS (SELECT step, pg_catalog.count(n) AS total, pg_catalog.max(names) AS names,
    COALESCE(pg_catalog.json_agg(payload ORDER BY n) FILTER (WHERE n<=500 AND used<=${limit}), '[]')::text AS chunk
    FROM __slr_ranked GROUP BY step)
  SELECT step,total,names,part,pg_catalog.substr(chunk,part,7600) AS payload FROM __slr_packed
  CROSS JOIN LATERAL pg_catalog.generate_series(1,pg_catalog.length(chunk),7600) AS parts(part)
  ORDER BY step,part`
}

// Capture size observations once per relation, also when a counter is
// used inside an aggregate. Never move a condition into the source query
// if it contains another counter. Only mutate a private copy of the AST.
function observations(analysis:Analysis, root:Scope) {
  const definitions:string[] = []
  const cache = new Map<string,string>()
  const fail = () => { throw Error('Размер объекта может измениться. Вынеси замер в список SELECT и передай имя объекта или столбец с его идентификатором.') }
  for (const scope of analysis.scopes) {
    if (scope.statement !== root.statement) continue
    const {targetList, ...other} = scope.ast
    const size = (n:Record<string,unknown>) => {
      const field = n as Node
      const fn = 'FuncCall' in field ? field.FuncCall : undefined
      return fn && counters.has(nameOf(fn.funcname).at(-1)!) ? fn : undefined
    }
    walk(other,n => {if (size(n)) fail()})
    for (const field of targetList ?? []) {
      if (!('ResTarget' in field)) continue
      walk(field,n => {
        const fn = size(n)
        if (!fn) return
        const arg = fn.args?.[0]
        if (scope !== root || !arg || fn.args?.length !== 1) return fail()
        const column = 'ColumnRef' in arg
        if (!column && !('A_Const' in arg || 'TypeCast' in arg && arg.TypeCast.arg && 'A_Const' in arg.TypeCast.arg)) return fail()
        const call = nameOf(fn.funcname).at(-1)!
        const id = '(' + sql(arg) + ')::pg_catalog.regclass'
        const signature = call + id
        let key = cache.get(signature)
        if (!key) {
          key = '__slr_read_' + cache.size
          cache.set(signature,key)
          const from = column && scope.ast.fromClause ? ' FROM ' + scope.ast.fromClause.map(sql).join(',') : ''
          const where = column && scope.ast.whereClause ? ' WHERE ' + sql(scope.ast.whereClause) : ''
          definitions.push(key + ' AS MATERIALIZED (SELECT __slr_oid, pg_catalog.' + call +
            '(__slr_oid) AS __slr_bytes FROM (SELECT DISTINCT ' + id + ' AS __slr_oid' + from + where + ') AS __slr_ids)')
        }
        const text = 'SELECT (SELECT __slr_bytes FROM ' + key + ' WHERE __slr_oid IS NOT DISTINCT FROM ' + id + ')'
        const sub = parseSync(text).stmts![0].stmt!
        const value = 'SelectStmt' in sub && sub.SelectStmt.targetList![0]
        if (!value || !('ResTarget' in value)) return fail()
        if (field.ResTarget.val === n && !field.ResTarget.name) field.ResTarget.name = call
        delete n.FuncCall
        Object.assign(n,value.ResTarget.val)
      })
    }
  }
  return definitions
}

export function compileTrace(analysis:Analysis, statement:number):TracePlan {
  const selected = analysis.statements[statement]
  if (analysis.error) return {reason:'Сначала исправь синтаксическую ошибку в запросе.'}
  if (!selected || selected.scope === undefined) return {reason:'Выбери команду SELECT.'}
  requireSafe(selected.ast)
  analysis = structuredClone(analysis)
  const root = analysis.scopes[selected.scope]
  const steps = analysis.steps.filter(s => analysis.scopes[s.scope].statement === statement)
  if (!steps.length) return {reason:'В запросе нет шагов выборки.'}
  const sources:TraceSource[] = []
  const definitions = observations(analysis,root)
  for (const step of steps) {
    const scope = analysis.scopes[step.scope]
    const chain = steps.filter(s => s.scope === step.scope && !auxiliary(s))
    const source = links(analysis,scope,step,chain)
    const expression = step.expression
    let text:string
    if ((step.kind === 'cte' || step.kind === 'recursive') && expression && 'CommonTableExpr' in expression) {
      const cte = expression.CommonTableExpr
      const traced = step.kind === 'recursive' && recursiveRows(cte,withSQL(scope),sql)
      text = traced || 'SELECT * FROM ' + quote(cte.ctename!)
    } else if (step.kind === 'subquery' && source.from.length) {
      text = 'SELECT * FROM ' + name(source.from[0])
    } else {
      text = body(analysis,scope,step,chain,source)
    }
    if (step.kind !== 'subquery') text = wrap(analysis,scope,text,source)
    // A recursive stream may terminate only because the outer SELECT
    // limits consumption. Never count the whole stream for a preview.
    if (source.candidate || steps.some(s => s.kind === 'recursive')) {
      text = 'SELECT * FROM (' + text + ') AS __slr_bounded LIMIT 501'
      source.bounded = true
    }
    definitions.push(name(step.id) + ' AS MATERIALIZED (\n' + text + '\n)')
    sources.push(source)
  }
  const relations = new Set<string>()
  for (const scope of analysis.scopes) {
    if (scope.statement !== statement) continue
    walk(scope.ast.fromClause,n => {
      if (!('RangeVar' in n)) return
      const {relname,schemaname,alias} = (n as Extract<Node,{RangeVar:unknown}>).RangeVar
      if (!schemaname && scope.sources.some(s => s.kind === 'cte' && s.alias === (alias?.aliasname ?? relname))) return
      relations.add((schemaname ? quote(schemaname) + '.' : '') + quote(relname!))
    })
  }
  const prefix = withSQL(root)
  const command = (prefix ? prefix + ',\n' : 'WITH ') + packageSQL(definitions,sources)
  const query = guardTrace(command,relations)
  const parsed = parseSync(query).stmts
  if (parsed?.length !== 1 || !parsed[0].stmt || !('SelectStmt' in parsed[0].stmt)) {
    throw Error('Не удалось построить единую выборку для разбора.')
  }
  return {sql:query,steps:sources.map(s => s.id),sources}
}
