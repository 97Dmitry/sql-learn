import type {Cell, Grid} from '../../../shared/sql'

export type ResultRule = {
  columns: string[]
  count: number
  bags: string[]
  decimal?: number[]
  keys?: number[]
  orders?: string[]
}

async function fingerprint(data: unknown): Promise<string> {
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
  if (!grid || grid.columns.length !== rule.columns.length) return 'Количество столбцов в результате не совпадает с указанным в задании.'
  const changed = grid.columns.findIndex((c, i) => c.name !== rule.columns[i])
  if (changed !== -1) return `Столбец №${changed + 1}: проверь название столбца и его место в списке SELECT.`
  if (grid.count !== rule.count) return `Строк ${grid.count > rule.count ? 'больше' : 'меньше'}, чем в контрольной выборке.`
  if (grid.clipped || grid.rows.length !== grid.count || grid.rows.some(row => row.length !== rule.columns.length)) {
    return 'Результат сокращён. Для сравнения нужны все строки и значения целиком.'
  }
  const {bag, order} = await resultHashes(grid.rows, rule)
  if (!rule.bags.includes(bag)) return 'Число строк совпадает. Проверь значения в столбцах и число повторений каждой строки.'
  if (order && !rule.orders?.includes(order)) {
    return 'Все строки совпадают, но их порядок отличается от указанного в задании.'
  }
  return ''
}
