import type {FuncCall, WindowDef} from 'libpg-query'
import type {Node, SelectStmt, Step, StepKind} from './types'
import {nameOf, SourceText, walk} from './source'

export type Emit = (kind: StepKind, title: string, explanation: string, lo: number, hi: number,
  extra?: Pick<Step, 'expression'|'target'|'dependency'|'side'>) => void

// The raw grammar tags explicit aggregate clauses. A plain function call
// needs catalog knowledge. These are PostgreSQL's built-in aggregate names.
const aggregates = new Set((
  'any_value array_agg avg bit_and bit_or bit_xor bool_and bool_or count every json_agg json_agg_strict ' +
  'jsonb_agg jsonb_agg_strict json_object_agg json_object_agg_strict json_object_agg_unique json_object_agg_unique_strict ' +
  'jsonb_object_agg jsonb_object_agg_strict jsonb_object_agg_unique jsonb_object_agg_unique_strict max min range_agg ' +
  'range_intersect_agg string_agg sum xmlagg corr covar_pop covar_samp regr_avgx regr_avgy regr_count regr_intercept ' +
  'regr_r2 regr_slope regr_sxx regr_sxy regr_syy stddev stddev_pop stddev_samp variance var_pop var_samp ' +
  'mode percentile_cont percentile_disc grouping'
).split(' '))

type Call = {expression: Node; target?: number; over?: WindowDef; at: number; name: string}

export function calls(ast: SelectStmt) {
  const result: Call[] = []
  function collect(value: unknown, target?: number) {
    walk(value, node => {
      const fn = node.FuncCall as FuncCall | undefined
      if (fn && fn.location != null && fn.location >= 0) {
        const path = nameOf(fn.funcname)
        const name = path.at(-1)!
        if (fn.over || fn.agg_star || fn.agg_order || fn.agg_filter || fn.agg_distinct || fn.agg_within_group ||
          (path.length === 1 || path[0] === 'pg_catalog') && aggregates.has(name)) {
          result.push({expression: node as Node, at:fn.location, over:fn.over, target, name})
        }
      }
      const json = (node.JsonArrayAgg ?? node.JsonObjectAgg) as {constructor?:{location?:number; over?:WindowDef}}|undefined
      if (json?.constructor?.location != null) {
        result.push({expression:node as Node, at:json.constructor.location, over:json.constructor.over, target,
          name:node.JsonArrayAgg ? 'json_arrayagg' : 'json_objectagg'})
      }
    })
  }
  ast.targetList?.forEach((value,i) => collect(value,i))
  collect([ast.havingClause, ast.sortClause, ast.windowClause])
  return result.sort((a,b) => a.at-b.at)
}

function callEnd(src: SourceText, lo: number, hi: number) {
  let i = lo
  while (i < hi && src.word(i) !== '(') i++
  if (i === hi) return lo+1
  i = src.after(i)
  if (src.word(i) === 'WITHIN') i = src.after(i+2)
  if (src.word(i) === 'FILTER') i = src.after(i+1)
  if (src.word(i) === 'OVER') i = src.after(i+1)
  return Math.min(i,hi)
}

export function expressions(src: SourceText, emit: Emit, found: Call[], hi: number, ast: SelectStmt, windows: boolean) {
  const definitions = new Map<string, WindowDef>()
  for (const node of ast.windowClause ?? []) {
    if ('WindowDef' in node && node.WindowDef.name) definitions.set(node.WindowDef.name,node.WindowDef)
  }
  for (const {expression,target,at,over,name} of found) {
    if (!!over !== windows) continue
    const start = src.at(at)
    const end = callEnd(src,start,hi)
    const extra = {expression,target}
    if (!over) {
      const filter = 'FuncCall' in expression && expression.FuncCall.agg_filter
      emit('aggregate','Агрегат ' + name,
        (filter ? 'FILTER оставляет для этого агрегата строки, где условие истинно. ' : '') +
        'Функция вычисляет одно значение на группу. Без GROUP BY все отобранные строки составляют одну группу.',
        start,end,extra)
      continue
    }
    const def = (over.name && definitions.get(over.name)) || over
    const parent = def.refname && definitions.get(def.refname)
    const ordered = !!(def.orderClause || parent && parent.orderClause)
    emit('window','Оконная функция ' + name,
      'Каждая строка сохраняется в результате. ' + (def.partitionClause || parent && parent.partitionClause
        ? 'PARTITION BY делит строки на разделы.' : 'Все строки образуют один раздел.') +
      (ordered ? ' ORDER BY внутри окна задаёт порядок в разделе.' : ''), start,end,extra)
    const spec = src.at(def.location ?? at)
    const stop = src.after(spec)
    const frame = src.level(spec+1,stop-1).find(i => ['RANGE','ROWS','GROUPS'].includes(src.word(i)))
    const mode = frame == null ? 'RANGE' : src.word(frame)
    const explanation = frame == null ? ordered
      ? 'По умолчанию рамка идёт от начала раздела до последней строки с тем же ключом сортировки, что у текущей строки.'
      : 'Без сортировки рамка по умолчанию включает весь раздел.'
      : mode === 'ROWS' ? 'Границы отсчитываются в строках относительно текущей строки.'
      : mode === 'GROUPS' ? 'Границы отсчитываются в группах строк с одинаковыми ключами сортировки.'
      : 'Границы определяются значениями ключа сортировки. Равные ключи образуют одну группу.'
    const ignores = ['rank','dense_rank','percent_rank','row_number','lag','lead','ntile','cume_dist'].includes(name)
    emit('frame','Рамка ' + mode, explanation + (ignores ? ' Функция ' + name + ' не зависит от рамки.' : ''),
      frame ?? spec,frame == null ? stop : stop-1,extra)
  }
}
