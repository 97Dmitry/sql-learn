import type {Cell, Grid} from '../sql'
import type {TraceQuery, TraceRow, TraceSource, TraceStep} from './traceTypes'

// PostgreSQL's record_out quotes fields containing whitespace, commas,
// quotes, parentheses and backslashes. Unquoted empty fields are SQL NULL.
function record(text:string, width:number):Cell[] {
  const values:Cell[] = []
  if (width === 0) return values
  let value = '', quoted = false, literal = false
  for (let i=1;i<text.length;i++) {
    const ch = text[i]
    if (quoted && (ch === '\\' || ch === '"' && text[i+1] === '"')) value += text[++i]
    else if (ch === '"') {
      quoted = !quoted
      literal = true
    } else if (!quoted && (ch === ',' || ch === ')')) {
      values.push(literal || value.length ? value : null)
      value = ''
      literal = false
    } else value += ch
  }
  if (values.length !== width || quoted) throw Error('Не удалось прочитать все поля промежуточной строки.')
  return values
}

type Metadata = {
  k?:string; members?:string[]; frame?:string[]; joined?:boolean|null; truth?:boolean|null
  outer?:string; rid?:string; parent?:string
}
type Item = {value:string; entry:TraceRow; meta:Metadata; position:number}
type Stage = {source:TraceSource; items:Item[]; trace:TraceStep}
const truth = (v:boolean|null) => v === null ? 'NULL' : v ? 'TRUE' : 'FALSE'

function stage(source:TraceSource, rows:Cell[][]):Stage {
  if (!rows.length) throw Error('Не получен результат шага ' + (source.id+1) + '.')
  const count = Number(rows[0][1])
  const header:string[] = JSON.parse(rows[0][2] ?? '[]')
  const packets:string[] = JSON.parse(rows.map(r => r[4]).join(''))
  const visible = header.flatMap((name,i) => name.startsWith('__slr_') ? [] : [i])
  const columns = visible.map(i => ({name:header[i],type:''}))
  const grid:Grid = {number:source.id+1,command:'SELECT',columns,count,clipped:count>packets.length,rows:[]}
  const items = packets.map((text,position):Item => {
    const start = text.indexOf('(')
    const numeric = new Set(start > 0 ? text.slice(1,start-1).split(',').map(Number) : [])
    const fields = record(text.slice(start),header.length)
    const field = (name:string) => fields[header.indexOf('__slr_'+name)] ?? undefined
    const values = visible.map(i => fields[i])
    grid.rows.push(values)
    const entry:TraceRow = {id:source.id + '/' + (position+1),parents:[]}
    const meta:Metadata = JSON.parse(field('meta') ?? '{}')
    meta.outer = field('outer')
    meta.rid = field('rid')
    meta.parent = field('parent')
    if (meta.truth !== undefined) entry.truth = truth(meta.truth)
    else if (source.kind === 'join' && meta.k?.split('.').includes('-')) {
      entry.reason = 'Строка сохранилась без подходящей пары. Поля отсутствующей стороны заполнены NULL.'
    } else if (meta.joined !== undefined) entry.truth = truth(meta.joined)
    else if (source.kind === 'where' || source.kind === 'having') entry.truth = 'TRUE'
    if (meta.rid) entry.iteration = Number(field('depth'))
    const signature = visible.map(i => {
      const field = fields[i]
      if (!numeric.has(i+1) || !field || !field.includes('.')) return field
      return field.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/,'')
    })
    return {entry,meta,position,value:JSON.stringify(signature)}
  })
  return {source,items,trace:{step:source.id,grid,rows:items.map(r => r.entry),omitted:count-items.length,lowerBound:source.bounded && count === 501}}
}

function contributors(source:TraceSource, item:Item, rank:number, left:Stage, right?:Stage):Item[] {
  const {kind} = source
  const {meta, position, value} = item
  const previous = left.items
  const k = meta.k
  if (kind === 'offset' && source.offset !== undefined) {
    return previous.slice(position+source.offset,position+source.offset+1)
  }
  if (kind === 'from') {
    const matches = previous.filter(p => p.meta.outer === meta.outer)
    const n = k && /^\d+$/.test(k) ? Number(k)-1 : position
    return matches.slice(n,n+1)
  }
  if (kind === 'join' || kind === 'lateral') {
    const pair = k?.split('.') ?? []
    const rightKey = pair.pop()
    const index = Number(rightKey) - 1
    const prefix = pair.join('.')
    const result = previous.filter(p => p.meta.k === prefix && p.meta.outer === meta.outer)
    if (right) {
      if (right.source.kind === 'lateral') result.push(...right.items.filter(p => p.meta.k === k))
      else if (right.source.kind === 'from') result.push(...right.items.filter(p => p.meta.k === rightKey))
      else if (index >= 0) {
        const candidates = right.items.filter(p => !p.meta.outer || p.meta.outer === prefix)
        if (candidates[index]) result.push(candidates[index])
      }
    }
    return result
  }
  if (kind === 'cte' || kind === 'subquery') return previous.slice(position,position+1)
  if (kind === 'recursive') {
    if (meta.parent) return []
    // SEARCH and CYCLE append bookkeeping fields after the anchor values.
    const width = left.trace.grid.columns.length
    const base = JSON.stringify(JSON.parse(value).slice(0,width))
    const options = previous.filter(p => p.value === base)
    return options.slice(rank,rank+1)
  }
  if (meta.members && !previous[0]?.meta.members) {
    const ids = new Set(meta.members)
    return previous.filter(p => ids.has(p.meta.k!) && p.meta.outer === meta.outer)
  }
  if (k !== undefined && previous[0]?.meta.k !== undefined) {
    const found = previous.filter(p => p.meta.k === k && p.meta.outer === meta.outer)
    if (found.length <= 1) return found
    const exact = found.filter(p => p.value === value)
    if (exact.length) return exact.slice(rank,rank+1)
    return found.includes(previous[position]) ? [previous[position]] : found.slice(rank,rank+1)
  }
  const a = previous.filter(p => p.value === value && p.meta.outer === meta.outer)
  if (right) {
    const b = right.items.filter(p => p.value === value && p.meta.outer === meta.outer)
    if (!source.all) return a.concat(b)
    if (kind === 'union') return a.concat(b).slice(rank,rank+1)
    if (kind === 'intersect') return a.slice(rank,rank+1).concat(b.slice(rank,rank+1))
    return a.slice(b.length+rank,b.length+rank+1)
  }
  if (kind === 'distinct') return a
  return a.slice(rank,rank+1)
}

function explain(kind:TraceSource['kind'], item:Item) {
  switch (kind) {
    case 'where': case 'having':
      if (item.entry.truth === 'NULL') return 'Условие дало NULL. Для отбора нужно TRUE.'
      if (item.entry.truth === 'FALSE') return 'Условие дало FALSE.'
      break
    case 'join': return 'Для строки нет подходящей пары в результате соединения.'
    case 'offset': return 'Строка попала в начало выборки, которое пропускает OFFSET.'
    case 'fetch': case 'limit': return 'Строка за пределами выбранной порции.'
    case 'distinctOn': return 'В этой группе первой оказалась другая строка.'
    case 'intersect': return 'Для этого экземпляра нет пары в другой ветви.'
    case 'except': return 'Этот экземпляр исключён при вычислении разности.'
  }
}

function connect(current:Stage, stages:Map<number,Stage>) {
  const {source,items} = current
  const [left,right] = source.from.map(i => stages.get(i))
  const step = left && source.kind === 'offset' && source.offset === undefined ?
    {...source,offset:left.trace.grid.count-current.trace.grid.count} : source
  const outer = source.context === undefined ? undefined : stages.get(source.context)
  const candidates = source.pairs === undefined ? undefined : stages.get(source.pairs)
  const ranks = new Map<string,number>()
  const used = new Set<string>()
  const lineage = new Map(items.map(item => [item.meta.rid,item.entry.id]))
  for (const item of items) {
    const {meta,entry} = item
    const key = JSON.stringify([meta.outer,meta.k,item.value])
    const rank = ranks.get(key) ?? 0
    ranks.set(key,rank+1)
    const found = left ? contributors(step,item,rank,left,right) : []
    const parents = new Set(found.map(r => r.entry.id))
    if (meta.parent && lineage.has(meta.parent)) parents.add(lineage.get(meta.parent)!)
    for (const pair of candidates?.items ?? []) {
      if (pair.meta.k === meta.k && pair.meta.outer === meta.outer && pair.entry.truth === 'TRUE') parents.add(pair.entry.id)
    }
    for (const dependency of source.nested ?? []) {
      for (const nested of stages.get(dependency)?.items ?? []) {
        const owner = nested.meta.outer
        if (!owner || owner === meta.k || meta.members?.includes(owner)) parents.add(nested.entry.id)
      }
    }
    if (outer && meta.outer) {
      for (const r of outer.items) if (r.meta.k === meta.outer) parents.add(r.entry.id)
    }
    if (meta.frame) {
      const frame = left?.items ?? items
      entry.frame = meta.frame.flatMap(id => frame.filter(r => r.meta.k === id &&
        r.meta.outer === meta.outer).map(r => r.entry.id))
    }
    if (meta.frame && (entry.frame!.length < meta.frame.length || meta.frame.length > 500) ||
        meta.members && meta.members.length > 500) entry.reason = 'Часть исходных строк за пределами показанной выборки.'
    entry.parents = [...parents]
    for (const id of parents) used.add(id)
  }
  for (const pair of candidates?.items ?? []) {
    if (pair.entry.truth !== 'TRUE') pair.entry.reason = 'Условие ON дало ' + pair.entry.truth + '. Пара не вошла в результат.'
  }
  if (current.trace.omitted || source.candidate) return
  if (source.kind === 'recursive') {
    const depth = Math.max(...items.map(r => r.entry.iteration ?? -1))
    for (const {entry} of items) {
      if (entry.iteration === depth) entry.reason = 'Следующая итерация не добавила строк.'
    }
  }
  for (const input of [left,right]) {
    if (!input) continue
    for (const item of input.items) {
      if (used.has(item.entry.id)) continue
      const why = explain(source.kind,item)
      if (why) {
        item.entry.reason = why
        ;(item.entry.excludedBy ??= []).push(source.id)
      }
    }
  }
}

export function unpack(plan:TraceQuery, grid:Grid):TraceStep[] {
  if (grid.clipped || grid.columns.length !== 5) throw Error('Не удалось получить все части ответа. Ограничь объём исходных данных.')
  if (Number(grid.rows[0]?.[0]) === -1) throw Error('В текущем сеансе pg_catalog должен стоять первым в пути поиска. Доступен разбор без запуска.')
  if (Number(grid.rows[0]?.[0]) === -2) throw Error('Проверь доступ на чтение всех столбцов. Для пользовательских представлений, политик защиты строк и нестандартных типов доступен разбор без запуска.')
  const stages = new Map<number,Stage>()
  for (const source of plan.sources) {
    const packets = grid.rows.filter(r => Number(r[0]) === source.id).sort((a,b) => Number(a[3])-Number(b[3]))
    stages.set(source.id,stage(source,packets))
  }
  for (const current of stages.values()) connect(current,stages)
  return [...stages.values()].map(s => s.trace)
}
