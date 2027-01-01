import type {Node, Relation, Scope, Source, SelectStmt} from './types'
import type {Emit} from './expressions'
import {nameOf, SourceText, walk} from './source'

type Names = Set<string>
type SourceRef = Pick<Source, 'name'|'alias'|'kind'|'scope'|'lateral'>

export function references(value: unknown, accept: (relation:string) => void, bare?: (column:string) => void) {
  walk(value,node => {
    if (!node.ColumnRef) return
    const names = nameOf((node.ColumnRef as {fields:unknown[]}).fields)
    if (names.length >= 2) accept(names.at(-2)!)
    else if (names.length === 1 && names[0] !== '*') bare?.(names[0])
  })
}

export function outputNames(ast: SelectStmt): string[] | undefined {
  while (ast.larg) ast = ast.larg
  const first = ast.valuesLists?.[0]
  if (first && 'List' in first) return first.List.items?.map((_,i) => 'column' + (i+1))
  const names: string[] = []
  for (const target of ast.targetList ?? []) {
    if (!('ResTarget' in target)) return
    const {name,val} = target.ResTarget
    if (name) names.push(name)
    else if (val && 'ColumnRef' in val) {
      const field = nameOf(val.ColumnRef.fields).at(-1)
      if (!field || field === '*') return
      names.push(field)
    } else if (val && 'FuncCall' in val) names.push(nameOf(val.FuncCall.funcname).at(-1)!)
    else return
  }
  return names
}

const joinText: Record<string,string> = {
  JOIN_LEFT:'Все строки слева сохраняются. Если пары нет, вместо значений справа появятся NULL.',
  JOIN_RIGHT:'Все строки справа сохраняются. Если пары нет, вместо значений слева появятся NULL.',
  JOIN_FULL:'Сохраняются строки обеих сторон. В недостающей части пары появятся NULL.',
  JOIN_INNER:'Остаются пары строк, которые удовлетворяют условию соединения.',
}

// A non-lateral derived table cannot see preceding siblings. A join alias
// hides both of its arguments outside the join.
export function sources(src: SourceText, scope: Scope, emit: Emit, lo: number, hi: number,
  scopes: Scope[], catalog: readonly Relation[],
  ctes: Map<string,number>, child: (ast: SelectStmt, label:string, lo:number, hi:number, lateral?:Names) => number) {
  const local: Names = new Set()
  const word = (i: number) => src.word(i)
  function read(node: Node, a: number, b: number, first: boolean, visible: Names): SourceRef {
    const [start,end] = src.trim(a,b)
    const indices = src.level(start,end)
    if ('JoinExpr' in node) {
      const join = node.JoinExpr
      // An aliased parenthesized join may include a list of new column names.
      if (word(start) === '(' && !indices.some(i => word(i) === 'JOIN')) {
        const inner = new Set(visible)
        const result = read(node,start+1,src.after(start)-1,first,inner)
        if (!join.alias) for (const n of inner) visible.add(n)
        else visible.add(join.alias.aliasname!)
        return result
      }
      const pivot = indices.findLast(i => word(i) === 'JOIN')!
      if (pivot == null) throw Error('Не удалось выделить условие JOIN.')
      let left = pivot
      while (left>start && ['INNER','LEFT','RIGHT','FULL','CROSS','OUTER','NATURAL'].includes(word(left-1))) left--
      const condition = indices.find(i => i>pivot && ['ON','USING'].includes(word(i))) ?? end
      const names = join.alias ? new Set(visible) : visible
      read(join.larg!,start,left,first,names)
      const right = read(join.rarg!,pivot+1,condition,false,names)
      const cartesian = !join.quals && !join.usingClause && !join.isNatural
      if (join.quals && condition < end) {
        emit('join','Проверка ON','Пара подходит только при TRUE. При FALSE или NULL соответствие не найдено.',
          condition,end,{expression:node,dependency:right.scope,side:'pairs'})
      }
      emit('join',cartesian ? 'CROSS JOIN' : src.span(left,pivot+1).sql,
        cartesian ? 'Каждая строка слева образует пару с каждой строкой справа.' : joinText[join.jointype!] ?? joinText.JOIN_INNER,
        left,end,{expression:node, dependency:right.scope})
      const alias = join.alias?.aliasname ?? ''
      if (alias) visible.add(alias)
      if (join.join_using_alias?.aliasname) visible.add(join.join_using_alias.aliasname)
      const ref: SourceRef = {kind:'join',name:alias,alias,lateral:false}
      if (alias) scope.sources.push({...src.span(a,b),...ref})
      return ref
    }
    const source = 'RangeTableSample' in node ? node.RangeTableSample.relation! : node
    let ref: SourceRef
    if ('RangeVar' in source) {
      const {schemaname,relname,alias,catalogname} = source.RangeVar
      const dependency = !schemaname ? ctes.get(relname!) : undefined
      ref = {kind:dependency == null ? 'relation' : 'cte', name:[catalogname,schemaname,relname].filter(Boolean).join('.'),
        alias:alias?.aliasname ?? relname!,lateral:false,scope:dependency}
    } else if ('RangeSubselect' in source) {
      const {alias,lateral,subquery} = source.RangeSubselect
      const name = alias?.aliasname ?? ''
      const open = indices.find(i => word(i) === '(')!
      const id = child((subquery as {SelectStmt:SelectStmt}).SelectStmt,name,open+1,src.after(open)-1,
        lateral ? new Set(visible) : undefined)
      ref = {kind:'subquery', name,alias:name,lateral:!!lateral,scope:id}
    } else {
      const value = Object.values(source)[0] as {alias?:{aliasname:string}; lateral?:boolean}
      let lateral = !!value.lateral
      // Function arguments may use columns of earlier sources even without
      // explicit LATERAL or a table qualifier. Do not query them in isolation.
      references(source,n => {if (visible.has(n)) lateral = true}, () => {if (visible.size) lateral = true})
      const name = src.span(start + Number(word(start)==='LATERAL'),indices.find(i => word(i) === '(') ?? end).sql
      ref = {kind:'function',name,alias:value.alias?.aliasname ?? name.split('.').at(-1)!,lateral}
    }
    if (ref.alias) visible.add(ref.alias)
    const aliases = nameOf((Object.values(source)[0] as {alias?:{colnames?:Node[]}}).alias?.colnames)
    let columns = ref.scope == null ? undefined : scopes[ref.scope].output
    if ('RangeVar' in source && ref.scope == null) {
      const {schemaname,relname} = source.RangeVar
      const candidates = catalog.filter(t => t.name === relname && (!schemaname || (t.schema ?? 'academy') === schemaname))
      if (candidates.length === 1) columns = candidates[0].columns.map(c => c.name)
    }
    if (aliases.length) columns = [...aliases,...columns?.slice(aliases.length) ?? []]
    scope.sources.push({...src.span(a,b),...ref,columns})
    if (ref.scope != null && !scope.depends.includes(ref.scope)) scope.depends.push(ref.scope)
    const extra = {expression:node,dependency:ref.scope}
    if (ref.lateral) emit('lateral','LATERAL','Для каждой строки слева источник справа может использовать значения этой строки.',a,b,extra)
    if (first) emit('from','FROM','Этот источник задаёт исходные строки выборки.',lo,b,extra)
    else if (!ref.lateral && ref.scope == null) {
      emit('from','Правый источник','С этими строками сопоставляются строки слева от соединения.',
        a,b,{...extra,side:'right'})
    }
    return ref
  }
  const ends = [...src.level(lo+1,hi).filter(i => word(i) === ','),hi]
  scope.ast.fromClause!.forEach((node,i) => {
    const start = i ? ends[i-1]+1 : lo+1
    const ref = read(node,start,ends[i],!i,local)
    if (i) emit('join','Соединение через запятую','Каждая строка предыдущих источников сочетается с каждой строкой этого источника.',
      start,ends[i],{expression:node,dependency:ref.scope})
  })
  return local
}
