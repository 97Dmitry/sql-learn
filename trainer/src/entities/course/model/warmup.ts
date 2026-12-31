import type {Answer} from '../../../shared/sql'

export const warmup = {
  id: 'warmup', number: 0, block: 'Разминка',
  text: 'Измени запрос в редакторе. Выведи пять самых дешёвых товаров среди тех, что стоят не меньше 60. Отсортируй их по возрастанию цены.\n\nПри одинаковой цене первым выведи товар с меньшим `product_id`. Сохрани состав и порядок столбцов.\n\nЕсли ты ещё не писал на SQL, начни с [первого запроса к таблице](../lecture/00-orientation.md). Разминку можно пропустить.',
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
    ['8', 'Old Dock Station', '60.00', '4.50'],
    ['5', 'Nebula Keyboard', '79.90', '4.40'],
    ['15', 'DockMini USB-C Hub', '79.90', '4.40'],
    ['6', 'Desk Lamp', '80.00', '3.80'],
    ['16', 'Aurora Lamp', '80.00', '3.80'],
  ]
  const grid = result.grids[0]
  if (result.error) return result.error.message
  if (!grid || grid.columns.map(c => c.name).join(',') !== 'product_id,product_name,price,rating') {
    return 'Сравни названия и порядок столбцов с исходным запросом.'
  }
  if (grid.count !== expected.length) return `Число строк в результате — ${grid.count}. Нужно ровно пять.`
  if (grid.rows.some(row => row[2] === null)) return 'У одного из товаров цена не указана. Можно ли установить, что он стоит не меньше 60?'
  if (grid.rows.some(row => Number(row[2]) < 60)) return 'В результате остались товары дешевле 60. Проверь условие отбора по цене.'
  if (!grid.rows.some(row => Number(row[2]) === 60)) return 'В результате нет товара с ценой 60. Проверь, включает ли условие это значение.'
  if (!expected.every((row, r) => row.every((s, c) => {
    const cell = grid.rows[r]?.[c]
    return cell != null && (c === 1 ? s === cell : Number(cell) === Number(s))
  }))) return 'Проверь состав и порядок строк. Какие значения определяют порядок при равной цене?'
  return ''
}
