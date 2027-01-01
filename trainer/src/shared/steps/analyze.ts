import type {Node, SelectStmt, ParseResult, RawStmt} from 'libpg-query'
import type {Analysis, Relation, Scope, Statement, StepKind} from './types'
import {SourceText, firstByte, nameOf, walk} from './source'
import {sources, references, outputNames} from './from'
import {calls, expressions, type Emit} from './expressions'

type Env = {ctes:Map<string,number>; outer:Set<string>}
type Block = {scope: Scope; lo:number; hi:number}
const operators = {SETOP_UNION:'union',SETOP_INTERSECT:'intersect',SETOP_EXCEPT:'except'} as const
const setText = {
  union: 'В результат входят строки обеих ветвей.',
  intersect: 'Остаются строки, присутствующие в обеих ветвях.',
  except: 'Из строк левой ветви вычитаются совпадения с правой.',
}

export function build(src: SourceText, parsed: ParseResult, catalog: readonly Relation[]): Analysis {
  const result: Analysis = {sql:src.sql,version:parsed.version!,scopes:[],steps:[],statements:[]}
  const word = (i:number) => src.word(i)
  const root = (): Env => ({ctes:new Map(),outer:new Set()})
  let statement = 0

  function reserve(ast: SelectStmt, kind:Scope['kind'], label:string, lo:number,hi:number,parent?:number): Block {
    const [a,b] = src.trim(lo,hi)
    const scope: Scope = {...src.span(a,b),id:result.scopes.length,parent,statement,kind,label,
      depends:[],sources:[],correlated:[],output:outputNames(ast),ast}
    result.scopes.push(scope)
    return {scope,lo:a,hi:b}
  }

  // Map a SelectStmt to the innermost matching pair of parentheses. Locations
  // on SELECT itself are absent in the raw tree. A lone SELECT has no children.
  function nested(ast: SelectStmt, lo:number, hi:number, taken:Set<number>): [number,number] {
    const anchor = src.at(firstByte(ast))
    function isQuery(i:number) {
      if (taken.has(i)) return false
      if (ast.larg && ast.rarg) {
        const operator = ast.op!.slice('SETOP_'.length)
        const tokens = src.level(i+1,src.after(i)-1)
        if (!tokens.some(k => word(k) === operator)) return false
        if (word(i+1) === '(') return true
      }
      return ['SELECT','WITH','TABLE','VALUES'].includes(word(i+1))
    }
    let i = src.tokens[anchor]?.parent ?? -1
    while (i >= lo) {
      if (isQuery(i) && src.after(i) <= hi) {
        taken.add(i)
        return [i+1,src.after(i)-1]
      }
      i = src.tokens[i].parent
    }
    const level = src.level(lo,hi)
    const verb = ast.withClause ? 'WITH' : ast.valuesLists ? 'VALUES' : ast.targetList?.some(t =>
      'ResTarget' in t && t.ResTarget.location === -1) ? 'TABLE' : 'SELECT'
    const start = level.find(j => word(j) === verb)
    if (start != null && start > lo && start <= anchor) {
      const end = level.find(j => j > start &&
        (word(j) === 'RETURNING' || word(j) === 'ON' && word(j+1) === 'CONFLICT'))
      return [start,end ?? hi]
    }
    for (let j=lo;j<hi;j++) {
      if (word(j) === '(' && isQuery(j)) {
        taken.add(j)
        return [j+1,src.after(j)-1]
      }
    }
    // Top-level query of EXPLAIN, CREATE VIEW, INSERT ... SELECT, etc.
    return [start ?? lo,hi]
  }

  function visit({scope,lo,hi}:Block, env:Env) {
    const {ast,id} = scope
    const emit: Emit = (kind,title,explanation,a,b,extra) => {
      const span = src.span(a,b)
      if (!span.sql) throw Error('Не удалось выделить фрагмент ' + title + '.')
      result.steps.push({...span,id:result.steps.length,scope:id,kind,title,explanation,...extra})
    }
    const ctes = new Map(env.ctes)
    if (ast.withClause) {
      const defs = ast.withClause.ctes!.map(node => {
        const c = (node as Extract<Node,{CommonTableExpr:unknown}>).CommonTableExpr
        const name = c.ctename!
        const a = src.at(c.location!)
        let open = a+1
        if (word(open) === '(') open = src.after(open)
        while (open < hi && word(open) !== '(') open++
        const end = src.after(open)
        const block = 'SelectStmt' in c.ctequery! ?
          reserve(c.ctequery.SelectStmt,'cte','CTE ' + name,open+1,end-1,id) : undefined
        if (block && c.aliascolnames) {
          block.scope.output = [...nameOf(c.aliascolnames),...block.scope.output?.slice(c.aliascolnames.length) ?? []]
        }
        return {name,a,open,end,node,block,query:c.ctequery}
      })
      const recursive = !!ast.withClause.recursive
      if (recursive) for (const {name,block} of defs) if (block) ctes.set(name,block.scope.id)
      const afterWith = src.level(defs.at(-1)!.end,hi)
        .find(i => ['SELECT','WITH','VALUES','TABLE','('].includes(word(i))) ?? lo
      for (const [j,{name,a,open,end,node,block,query}] of defs.entries()) {
        const dependency = block?.scope.id
        let repeats = false
        if (block) {
          const before = result.scopes.length
          visit(block,{...env,ctes})
          ctes.set(name,dependency!)
          scope.depends.push(dependency!)
          repeats = recursive && [block.scope,...result.scopes.slice(before)].some(s =>
            s.sources.some(v => v.kind === 'cte' && v.scope === dependency))
        } else {
          const taken = new Set<number>()
          walk(query,n => {
            if (!n.SelectStmt) return
            const sub = n.SelectStmt as SelectStmt
            const [x,y] = nested(sub,open+1,end-1,taken)
            const child = reserve(sub,'subquery','Выборка внутри CTE ' + name,x,y,id)
            visit(child,{...env,ctes})
            scope.depends.push(child.scope.id)
          })
        }
        const finish = defs[j+1] ? defs[j+1].a-1 : afterWith
        let explanation = repeats ? 'Начальная ветвь даёт первые строки. Следующая использует строки предыдущей итерации. Рекурсия заканчивается, когда новых строк нет.' :
          block ? 'Остальные части запроса могут использовать результат этой выборки по имени ' + name + '.' :
            'Внутри WITH есть команда изменения данных. Её результат зависит от RETURNING.'
        if ('CommonTableExpr' in node && node.CommonTableExpr.search_clause) {
          explanation += ' SEARCH добавляет ключ для сортировки результата обхода.'
        }
        if ('CommonTableExpr' in node && node.CommonTableExpr.cycle_clause) {
          explanation += ' CYCLE отмечает циклы и прекращает обход ветви при повторной встрече ключа.'
        }
        emit(repeats ? 'recursive' : 'cte',(repeats ? 'Рекурсивный CTE ' : 'CTE ') + name,
          explanation,a,finish,{expression:node,dependency})
      }
      lo = afterWith
    }
    const top = src.level(lo,hi)
    const clauses = new Map<string,number>()
    for (const i of top) {
      const w = word(i)
      if (word(i-1) === '.') continue
      if (w === 'ORDER' && word(i+1)==='BY' && ast.sortClause ||
          w === 'OFFSET' && ast.limitOffset ||
          (w === 'LIMIT' || w === 'FETCH') && ast.limitCount ||
          w === 'FOR' && ast.lockingClause) {
        if (!clauses.has(w)) clauses.set(w,i)
      }
    }
    const tail = Math.min(hi,...clauses.values())
    const endOf = (start:number) => Math.min(hi,...Array.from(clauses.values()).filter(i => i>start))
    function clause(token:string,kind:StepKind,explanation:string,expression?:Node) {
      const start = clauses.get(token)
      if (start != null) emit(kind,token + (['ORDER','GROUP'].includes(token) ? ' BY' : ''),explanation,start,endOf(start),{expression})
    }
    let distinctOn = false
    const distinct = () => {
      const d = clauses.get('DISTINCT')
      if (d == null) return
      emit(distinctOn ? 'distinctOn' : 'distinct', distinctOn ? 'DISTINCT ON' : 'DISTINCT',
        distinctOn ? 'Для каждого сочетания ключей остаётся первая строка. Если порядок не определён полностью, выбор строки может меняться.' :
          'Из нескольких строк с одинаковыми выходными значениями остаётся одна. Два NULL здесь считаются равными.',
        d,distinctOn ? src.after(d+2) : d+1)
    }
    if (ast.larg && ast.rarg) {
      const [a,b] = src.trim(lo,tail)
      const kind = operators[ast.op as keyof typeof operators]
      const op = kind.toUpperCase()
      const split = src.level(a,b).findLast(i => word(i) === op)
      if (split == null) throw Error('Не удалось разделить ветви ' + op + '.')
      const after = split + (['ALL','DISTINCT'].includes(word(split+1)) ? 2 : 1)
      const left = reserve(ast.larg,'branch','Левая ветвь ' + op,a,split,id)
      const right = reserve(ast.rarg,'branch','Правая ветвь ' + op,after,b,id)
      scope.depends.unshift(left.scope.id,right.scope.id)
      visit(left,{...env,ctes})
      visit(right,{...env,ctes})
      emit(kind,op+(ast.all ? ' ALL' : ''),setText[kind] + (ast.all ?
        ' ALL учитывает число повторов каждой строки.' : ' Повторы устраняются.'),split,after)
    } else {
      const [a,b] = src.trim(lo,tail)
      const indices = src.level(a,b)
      for (const i of indices) {
        if (word(i-1)==='.') continue
        const w = word(i)
        if (w==='WHERE' && ast.whereClause || w==='GROUP' && word(i+1)==='BY' && ast.groupClause ||
          w==='HAVING' && ast.havingClause || w==='WINDOW' && ast.windowClause || w==='INTO' && ast.intoClause ||
          w==='DISTINCT' && i===a+1 && ast.distinctClause) clauses.set(w,i)
      }
      if (ast.valuesLists) emit('values','VALUES','Каждый набор значений образует одну строку.',a,b)
      const fromAnchor = src.at(firstByte(ast.fromClause))
      const from = word(a)==='TABLE' ? a : indices.findLast(i => i<fromAnchor && word(i)==='FROM' && word(i-1)!=='.' && word(i-1)!=='DISTINCT')
      const local = new Set<string>()
      const taken = new Set<number>()
      const inside = (sub:SelectStmt,label:string,x:number,y:number,lateral?:Set<string>) => {
        taken.add(x-1)
        const child = reserve(sub,lateral ? 'lateral' : 'subquery', label ? 'Подзапрос ' + label : 'Подзапрос',x,y,id)
        visit(child,{ctes,outer:new Set([...env.outer,...lateral ?? []])})
        return child.scope.id
      }
      if (ast.fromClause && from != null) {
        clauses.set('FROM',from)
        const names = sources(src,scope,emit,from,Math.min(endOf(from),b),result.scopes,catalog,ctes,inside)
        names.forEach(n => local.add(n))
      }
      const capture = (n:string) => {
        if (!local.has(n) && env.outer.has(n) && !scope.correlated.includes(n)) scope.correlated.push(n)
      }
      references(ast,capture,column => {
        // A bare column resolves at the nearest level. Without a catalog a
        // local table can shadow an outer column, so leave that link open.
        if (!env.outer.size || local.has(column) ||
          scope.sources.some(s => !s.columns || s.columns.includes(column))) return
        let parent = scope.parent
        while (parent != null) {
          const outer = result.scopes[parent]
          const visible = outer.sources.filter(s => env.outer.has(s.alias))
          const matches = visible.filter(s => s.alias === column || s.columns?.includes(column))
          if (matches.length === 1) capture(matches[0].alias)
          if (matches.length || visible.some(s => !s.columns)) break
          parent = outer.parent
        }
      })
      const links: {at:number; node:Node; sub:SelectStmt}[] = []
      const {withClause: _with, ...ordinary} = ast
      walk(ordinary,node => {
        const sub = (node.SubLink as {subselect:{SelectStmt:SelectStmt}})?.subselect?.SelectStmt
        if (sub) links.push({at:firstByte(sub),sub,node:node as Node})
      })
      for (const {sub,node} of links.sort((l,r) => l.at-r.at)) {
        const [x,y] = nested(sub,a,hi,taken)
        const child = reserve(sub,'subquery','Вложенная выборка',x,y,id)
        visit(child,{ctes,outer:new Set([...env.outer,...local])})
        scope.depends.push(child.scope.id)
        const correlated = child.scope.correlated
        emit('subquery','Подзапрос',correlated.length ?
          'Подзапрос использует значения из внешних источников ' + correlated.join(', ') + '.' :
          'Результат подзапроса используется в выражении внешнего запроса.',x,y,
          {expression:node,dependency:child.scope.id})
      }
      clause('WHERE','where','Остаются строки, для которых условие истинно. FALSE и NULL исключают строку.',ast.whereClause)
      clause('GROUP','group','Строки с одинаковыми значениями ключей образуют группу. NULL в ключе группы объединяются.')
      const functions = calls(ast)
      expressions(src,emit,functions,b,ast,false)
      clause('HAVING','having','Остаются группы, для которых условие истинно.',ast.havingClause)
      expressions(src,emit,functions,b,ast,true)
      if (ast.windowClause && !functions.some(f => f.over)) {
        clause('WINDOW','window','Здесь заданы именованные окна для оконных функций.')
      }
      if (!ast.valuesLists) {
        const end = Math.min(b,...['FROM','WHERE','GROUP','HAVING','WINDOW','INTO'].map(k => clauses.get(k) ?? b))
        emit('select','SELECT','Вычисляются выражения списка SELECT. Они определяют столбцы результата.',a,end===a ? b : end)
      }
      distinctOn = ast.distinctClause != null && word(a+2) === 'ON'
      if (!distinctOn) distinct()
    }
    clause('ORDER','order','Строки располагаются по ключам сортировки. При равных ключах взаимный порядок строк не определён.')
    if (distinctOn) distinct()
    clause('OFFSET','offset','Начальные строки пропускаются.',ast.limitOffset)
    clause('LIMIT','limit','Ограничивается число оставшихся строк. LIMIT ALL сохраняет их все.',ast.limitCount)
    clause('FETCH','fetch',ast.limitOption === 'LIMIT_OPTION_WITH_TIES' ?
      'К выбранным строкам добавляются все строки с тем же ключом сортировки, что у последней.' :
      'В результат входит не больше указанного числа строк.',ast.limitCount)
    clause('FOR','lock','Запрос требует блокировки выбранных строк.')
    clause('INTO','into','Запрос создаёт таблицу для результата выборки.')
  }

  function add(raw: RawStmt) {
    const lo = src.at(raw.stmt_location ?? 0)
    const hi = raw.stmt_len ? src.at((raw.stmt_location ?? 0)+raw.stmt_len) : src.tokens.length
    const ast = raw.stmt!
    const entry: Statement = {...src.span(lo,hi),kind:Object.keys(ast)[0],ast}
    statement = result.statements.push(entry)-1
    if ('SelectStmt' in ast) {
      const block = reserve(ast.SelectStmt,'query','Запрос ' + (statement+1),lo,hi)
      entry.scope = block.scope.id
      visit(block,root())
    } else {
      const taken = new Set<number>()
      walk(ast,node => {
        if (!node.SelectStmt) return
        const sub = node.SelectStmt as SelectStmt
        const [a,b] = nested(sub,lo,hi,taken)
        const block = reserve(sub,'query','Выборка внутри команды ' + (statement+1),a,b)
        entry.scope ??= block.scope.id
        visit(block,root())
      })
    }
  }

  for (const raw of parsed.stmts ?? []) add(raw)
  return result
}
