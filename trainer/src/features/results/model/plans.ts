export type PlanInput = {raw: string; source: string; sql?: string; server?: string; conditions?: string}
export type Fields = Record<string, unknown>
export type PlanNode = {
  id: number
  parent?: number
  depth: number
  position: number
  fields: Fields
  title: string
  type: string
}
export type PlanRun = {
  input: PlanInput
  documents: Fields[]
  nodes: PlanNode[]
  error?: string
}
export type Pair = {left: number; right: number}

export function isObject(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function fieldText(fields: Fields, key: string) {
  const value = fields[key]
  return typeof value === 'string' ? value : ''
}

export const buffers = {
  'Shared Hit Blocks': 'Общие · из кеша',
  'Shared Read Blocks': 'Общие · прочитано',
  'Shared Dirtied Blocks': 'Общие · загрязнено',
  'Shared Written Blocks': 'Общие · записано',
  'Local Hit Blocks': 'Локальные · из кеша',
  'Local Read Blocks': 'Локальные · прочитано',
  'Local Dirtied Blocks': 'Локальные · загрязнено',
  'Local Written Blocks': 'Локальные · записано',
  'Temp Read Blocks': 'Временные · прочитано',
  'Temp Written Blocks': 'Временные · записано',
}

const times = ['Actual Startup Time', 'Actual Total Time']
const integerCounts = ['Actual Loops', 'Workers Planned', 'Workers Launched', ...Object.keys(buffers)]
const counts = ['Plan Rows', 'Actual Rows', ...times, ...integerCounts,
  'Planning Time', 'Execution Time', 'Total Cost', 'Startup Cost']

function validate(fields: Fields, title: string) {
  for (const key of counts) {
    const value = fields[key]
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
      throw new Error(title + ' — в поле «' + key + '» ожидается неотрицательное число.')
    }
    if (value !== undefined && integerCounts.includes(key) && !Number.isInteger(value)) {
      throw new Error(title + ' — в поле «' + key + '» ожидается целое число.')
    }
  }
}

function nodeTitle(type: string, fields: Fields) {
  const get = (key: string) => fieldText(fields, key)
  const name = get('Relation Name') || get('CTE Name') || get('Function Name') || get('Subplan Name')
  const alias = get('Alias')
  const index = get('Index Name')
  return [type, name && [get('Schema'), name].filter(Boolean).join('.'),
    alias !== name && alias, index].filter(Boolean).join(' · ')
}

// Keep the original text even if it is incomplete. PostgreSQL may emit multiple
// plans, e.g. for rewritten commands. Do not select only the first one.
export function parsePlan(input: PlanInput): PlanRun {
  try {
    const json: unknown = JSON.parse(input.raw)
    const roots = (Array.isArray(json) ? json : [json]).flatMap((record: unknown) => {
      // Some SQL clients export the result row with its column name.
      if (!isObject(record) || 'Plan' in record || !('QUERY PLAN' in record)) return [record]
      const value = record['QUERY PLAN']
      const plans: unknown = typeof value === 'string' ? JSON.parse(value) : value
      return Array.isArray(plans) && plans.length ? plans : [plans]
    })
    if (!roots.length) throw new Error('В массиве JSON нет планов.')
    const documents: Fields[] = []
    const nodes: PlanNode[] = []
    for (const [position, document] of roots.entries()) {
      if (!isObject(document) || !isObject(document.Plan)) {
        throw new Error('В объекте №' + (position + 1) + ' нет плана в поле Plan.')
      }
      validate(document, 'План №' + (position + 1))
      documents.push(document)
      const stack: {raw: unknown; position: number; parent?: number; depth: number}[] =
        [{raw: document.Plan, position, depth: 0}]
      while (stack.length) {
        const {raw, ...place} = stack.pop()!
        const id = nodes.length
        const title = 'Узел №' + (id + 1)
        if (!isObject(raw) || !fieldText(raw, 'Node Type').trim()) {
          throw new Error(title + ' — укажи тип операции в поле Node Type.')
        }
        validate(raw, title)
        if ('Workers' in raw) {
          if (!Array.isArray(raw.Workers) || !raw.Workers.every(isObject)) {
            throw new Error(title + ' — в поле Workers ожидается массив с данными рабочих процессов.')
          }
          for (const worker of raw.Workers) validate(worker, title + ', рабочий процесс')
        }
        const type = fieldText(raw, 'Node Type')
        nodes.push({id, ...place, type, fields: raw, title: nodeTitle(type, raw)})
        if (!('Plans' in raw)) continue
        if (!Array.isArray(raw.Plans)) {
          throw new Error(title + ' — в поле Plans ожидается массив дочерних узлов.')
        }
        for (let i = raw.Plans.length - 1; i >= 0; i--) {
          stack.push({raw: raw.Plans[i], position: i, parent: id, depth: place.depth + 1})
        }
      }
    }
    return {input, documents, nodes}
  } catch (e) {
    const reason = e instanceof SyntaxError ? 'Не удалось прочитать JSON. Возможно, часть текста потерялась при копировании.'
      : e instanceof Error ? e.message : 'Не удалось прочитать план.'
    return {input, documents: [], nodes: [], error: reason + ' Вставь полный вывод EXPLAIN (FORMAT JSON).'}
  }
}

export function measurement(fields: Fields, key: string): number | undefined {
  if (fields['Actual Loops'] === 0 && (times.includes(key) || key === 'Actual Rows')) return undefined
  return typeof fields[key] === 'number' ? fields[key] : undefined
}

export function execution(fields: Fields) {
  const loops = measurement(fields, 'Actual Loops')
  const rows = measurement(fields, 'Actual Rows')
  if (loops === 0) return 'Узел не выполнялся'
  if (loops === undefined) return 'Нет данных о запусках'
  if (rows === undefined) return 'Нет данных о строках'
  // EXPLAIN rounds per-loop averages. Zero can hide a nonzero total.
  if (loops === 1 && rows === 0) return 'Узел вернул 0 строк'
  return 'Строк в среднем за запуск · ' + rows
}

// Match by object when the access method changes, e.g. Seq Scan → Index Scan.
// A repeated identity on either side is ambiguous, including after reordering.
function identity(node: PlanNode) {
  const get = (key: string) => fieldText(node.fields, key)
  const relation = get('Relation Name')
  const object = relation || get('CTE Name') || get('Function Name') || get('Index Name')
  return JSON.stringify([relation && node.type.endsWith('Scan') ? 'relation scan' : node.type,
    get('Schema'), object, get('Alias') || relation, get('Subplan Name')])
}

function groups(nodes: PlanNode[]) {
  const ids = new Map<string, number[]>()
  for (const node of nodes) {
    const key = identity(node)
    if (!ids.has(key)) ids.set(key, [])
    ids.get(key)!.push(node.id)
  }
  return ids
}

export function matchPlans(left: PlanNode[], right: PlanNode[], manual: Pair[]) {
  const a = groups(left)
  const b = groups(right)
  const forward = new Map<number, number>()
  const reverse = new Map<number, number>()
  const ambiguousLeft = new Set<number>()
  const ambiguousRight = new Set<number>()
  const connect = (x: number, y: number) => {
    forward.set(x, y)
    reverse.set(y, x)
  }
  for (const {left: x, right: y} of manual) connect(x, y)
  for (const [key, xs] of a) {
    const ys = b.get(key)
    if (!ys) continue
    if (xs.length === 1 && ys.length === 1) {
      if (!forward.has(xs[0]) && !reverse.has(ys[0])) connect(xs[0], ys[0])
    } else if (xs.some(x => !forward.has(x)) && ys.some(y => !reverse.has(y))) {
      for (const x of xs) if (!forward.has(x)) ambiguousLeft.add(x)
      for (const y of ys) if (!reverse.has(y)) ambiguousRight.add(y)
    }
  }
  return {forward, reverse, ambiguousLeft, ambiguousRight}
}

export function pairNodes(manual: Pair[], pair: Pair) {
  return [...manual.filter(p => p.left !== pair.left && p.right !== pair.right), pair]
}

function sameValue(a: unknown, b: unknown): boolean {
  const stack: [unknown, unknown][] = [[a, b]]
  while (stack.length) {
    const [x, y] = stack.pop()!
    if (x === y) continue
    if (Array.isArray(x) && Array.isArray(y) && x.length === y.length) {
      for (let i = 0; i < x.length; i++) stack.push([x[i], y[i]])
    } else if (isObject(x) && isObject(y) && Object.keys(x).length === Object.keys(y).length) {
      for (const key of Object.keys(x)) {
        if (!Object.hasOwn(y, key)) return false
        stack.push([x[key], y[key]])
      }
    } else return false
  }
  return true
}

export function changes(a: Fields, b: Fields, skip = 'Plans') {
  const value = (fields: Fields, key: string) => {
    if (!Object.hasOwn(fields, key)) return undefined
    return counts.includes(key) ? measurement(fields, key) : fields[key]
  }
  const different = []
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (key === skip) continue
    const before = value(a, key)
    const after = value(b, key)
    if (sameValue(before, after)) continue
    const delta = typeof before === 'number' && typeof after === 'number' && counts.includes(key)
      ? Number((after - before).toPrecision(12)) : undefined
    different.push({key, before, after, delta})
  }
  return different
}

export function moved(a: PlanNode, b: PlanNode, forward: Map<number, number>) {
  if (a.position !== b.position) return true
  if (a.parent === undefined || b.parent === undefined) return a.parent !== b.parent
  // Absence of a unique match for the parents is not evidence that a
  // child moved. The UI shows both locations for manual inspection.
  return forward.has(a.parent) ? forward.get(a.parent) !== b.parent : undefined
}
