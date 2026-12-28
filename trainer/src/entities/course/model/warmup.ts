import type {Answer} from '../../../shared/sql'

export const warmup = {
  id: 'warmup', number: 0, block: 'Разминка',
  text: 'Измени запрос в редакторе: выведи **пять самых дешёвых товаров** с ценой **от 60 включительно**. При равной цене первым идёт товар с меньшим кодом.\n\nОставь столбцы в том же порядке.',
}
export const example = `SELECT
    product_id,
    product_name,
    price,
    rating
FROM academy.products
WHERE price < 100
ORDER BY price, product_id
LIMIT 5;`

export function warmupCheck(result: Answer) {
  const expected = [
    ['8', 'Old Dock Station', '60.00', '2.90'],
    ['5', 'Nebula Keyboard', '79.90', '4.40'],
    ['15', 'DockMini USB-C Hub', '79.90', '4.40'],
    ['18', 'Capsule SSD', '129.90', '4.90'],
    ['11', 'ViewMax 24', '199.00', '4.20'],
  ]
  const grid = result.grids[0]
  if (result.error) return result.error.message
  if (!grid || grid.columns.map(c => c.name).join(',') !== 'product_id,product_name,price,rating') {
    return 'Сверь количество, названия и порядок столбцов с исходной выборкой.'
  }
  if (grid.count !== expected.length) return `В результате ${grid.count} строк. Требуется ровно пять.`
  if (grid.rows.some(row => row[2] === null || Number(row[2]) < 60)) return 'В выдаче осталась цена ниже порога. Проверь, с какой стороны границы находятся подходящие цены.'
  if (!grid.rows.some(row => Number(row[2]) === 60)) return 'Строка на самой границе пропала. Включает ли условие значение 60?'
  if (!expected.every((row, r) => row.every((s, c) => {
    const cell = grid.rows[r]?.[c]
    return cell != null && (c === 1 ? s === cell : Number(cell) === Number(s))
  }))) return 'Проверь состав и порядок строк. Какие значения определяют порядок при равной цене?'
  return ''
}
