import type {TrialPart, ResultRule} from './trials'
import type {Cell, Grid} from '../../../shared/sql'

export type {ResultRule} from './trials'

export async function fingerprint(data: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

// A column named "price" can also be formatted text. Only the exercise
// contract can permit varying scale. Never round to a JavaScript Number.
function normalize(cell: Cell) {
  if (!cell || !/^-?\d+\.\d+$/.test(cell)) return cell
  return cell.replace(/0+$/, '').replace(/\.$/, '')
}

export async function resultHashes(input: Cell[][], {decimal, keys}: Pick<ResultRule, 'decimal' | 'keys'>) {
  const rows = decimal ? input.map(row => row.map((v, i) => decimal.includes(i) ? normalize(v) : v)) : input
  // Sort serialized rows, retaining duplicates, NULL, and empty strings.
  const bag = await fingerprint(rows.map(row => JSON.stringify(row)).sort())
  // Preserve only the required order; tied rows may appear in any order.
  const order = keys && await fingerprint(rows.map(row => keys.map(i => row[i])))
  return {bag, order}
}

// Return the first observable discrepancy, without giving away an answer.
// A matching snapshot is evidence for this dataset only; it never grants credit.
export async function discrepancy(rule: ResultRule, grid?: Grid): Promise<string> {
  if (!grid || grid.columns.length !== rule.columns.length) return 'Количество столбцов отличается от указанного в задании.'
  const changed = grid.columns.findIndex((c, i) => c.name !== rule.columns[i])
  if (changed !== -1) return `Столбец №${changed + 1}: проверь название столбца и его место в списке SELECT.`
  if (grid.count !== rule.count) return `Строк ${grid.count > rule.count ? 'больше' : 'меньше'}, чем в контрольной выборке.`
  if (grid.clipped || grid.rows.length !== grid.count || grid.rows.some(row => row.length !== rule.columns.length)) {
    return 'Результат сокращён. Для сравнения нужны все строки и значения целиком.'
  }
  const {bag, order} = await resultHashes(grid.rows, rule)
  if (!rule.bags.includes(bag)) return 'Число строк совпадает. Проверь значения и то, сколько раз встречается каждая строка.'
  if (order && !rule.orders?.includes(order)) {
    return 'Все строки совпадают, но их порядок отличается от указанного в задании.'
  }
  return ''
}

export async function checkTrial(part: TrialPart, input: number, grid: Grid, control?: Grid) {
  const rules = part.inputs[input].rules
  if (!grid.columns.length || grid.clipped || grid.count !== grid.rows.length ||
      grid.rows.some(r => r.length !== grid.columns.length)) {
    return 'Тренажёр получил неполный результат. Для проверки нужны все строки и значения целиком.'
  }
  if (!rules?.length) {
    if (!control) return undefined
    if (!control.columns.length || control.clipped || control.count !== control.rows.length ||
        control.rows.some(r => r.length !== control.columns.length)) {
      return 'Результат контрольного запроса неполный. Для сравнения нужны все строки и значения целиком.'
    }
    const keys = part.controlKeys?.length ? part.controlKeys : undefined
    if (keys?.some(k => k >= control.columns.length)) return 'В результате контрольного запроса не хватает столбцов для проверки порядка строк.'
    const {bag, order} = await resultHashes(control.rows, {keys})
    return discrepancy({columns:control.columns.map(c => c.name), count:control.count, bags:[bag],
      keys, orders:order ? [order] : undefined}, grid)
  }
  let issue = ''
  for (const rule of rules) {
    if (part.clock) {
      if (grid.count !== 1 || grid.columns.length !== 3 ||
          rule.columns.some((name,i) => name !== grid.columns[i].name)) return 'Выведи одну строку со столбцами tx, stmt и observed.'
      const times = grid.rows[0]
      return grid.columns.every(c => c.type === 'timestamp with time zone') &&
        times.every((v,i) => v !== null && (!i || v >= times[i-1]!))
        ? '' : 'Проверь типы столбцов и порядок меток времени. В этих столбцах не должно быть NULL.'
    }
    if (part.equal) {
      const keys = part.equal
      if (grid.count !== rule.count || rule.columns.length !== grid.columns.length ||
          rule.columns.some((name,i) => name !== grid.columns[i].name)) return 'Проверь число строк, названия и порядок столбцов.'
      return grid.rows.every(row => keys.every(i => row[i] != null && row[i] === row[keys[0]]))
        ? '' : 'В каждой строке сравниваемые значения должны совпадать. NULL в этих столбцах недопустим.'
    }
    if (grid.columns.length !== rule.columns.length) {
      issue ||= 'Проверь число столбцов в результате.'
      continue
    }
    if (!('bags' in rule)) throw new Error('Для этого набора данных нет критерия проверки. Сверь результат с условием задания.')
    const message = await discrepancy(part.ignoreNames ? {...rule, columns:grid.columns.map(c => c.name)} : rule, grid)
    if (!message) return ''
    if (!issue || grid.count === rule.count) issue = message
  }
  const proof = part.inputs[input].proof
  if (proof?.length && rules.length === 1 && 'bags' in rules[0] && grid.count <= 500) {
    const rule = rules[0]
    if (grid.columns.length !== rule.columns.length ||
        !part.ignoreNames && grid.columns.some((c,i) => c.name !== rule.columns[i])) return issue
    const remaining = new Map<string, number>()
    for (const hash of proof) remaining.set(hash, (remaining.get(hash) ?? 0) + 1)
    const actual = await Promise.all(grid.rows.map(row => resultHashes([row], rule)))
    for (const [i,{bag}] of actual.entries()) {
      const n = remaining.get(bag) ?? 0
      if (!n) {
        const sample = JSON.stringify(grid.rows[i])
        return issue + ' Проверь строку №' + (i+1) + ' ' + (sample.length > 110 ? sample.slice(0,110)+'…' : sample) +
          (remaining.has(bag) ? '. Она встречается чаще, чем в контрольной выборке.' : '. В контрольной выборке такой строки нет.')
      }
      remaining.set(bag,n-1)
    }
  }
  return issue
}
