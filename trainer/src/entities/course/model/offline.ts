import type {Cell, Grid} from '../../../shared/sql'

export type ResultRule = {
  columns: string[]
  count: number
  bags: string[]
  keys?: number[]
  order?: string
}

async function fingerprint(data: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

// Preserve wire text. Only allow insignificant decimal scale differences for
// the numeric measures in these exercises. Never round to a JS Number.
const measures = new Set(['price', 'price_with_markup', 'rating', 'amount'])
function normalize(name: string, cell: Cell) {
  if (!cell || !measures.has(name) || !/^-?\d+\.\d+$/.test(cell)) return cell
  return cell.replace(/0+$/, '').replace(/\.$/, '')
}

// Return the first observable discrepancy, without giving away an answer.
// A matching snapshot is evidence for this dataset only; it never grants credit.
export async function discrepancy(rule: ResultRule, grid?: Grid): Promise<string> {
  if (!grid || grid.columns.length !== rule.columns.length) return 'Количество столбцов отличается от условия.'
  const changed = grid.columns.findIndex((c, i) => c.name !== rule.columns[i])
  if (changed !== -1) return `Столбец №${changed + 1}: проверь имя и положение в списке вывода.`
  if (grid.count !== rule.count) return `Строк ${grid.count > rule.count ? 'больше' : 'меньше'}, чем в контрольной выборке.`
  if (grid.clipped || grid.rows.length !== grid.count) return 'Вывод сокращён. Сравнение полных строк невозможно.'
  const rows = grid.rows.map(row => row.map((v, i) => normalize(rule.columns[i], v)))
  // Sort serialized rows, retaining duplicates, NULL, and empty strings.
  const bag = await fingerprint(rows.map(row => JSON.stringify(row)).sort())
  if (!rule.bags.includes(bag)) return 'Число строк совпадает, но отличаются значения или повторы. Проверь состав выборки.'
  const keys = rule.keys
  if (keys && await fingerprint(rows.map(row => keys.map(i => row[i]))) !== rule.order) {
    return 'Состав строк совпадает. Отличается порядок по обязательным ключам сортировки.'
  }
  return ''
}
