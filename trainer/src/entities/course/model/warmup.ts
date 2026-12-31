import {checkTrial} from './offline'
import type {TrialPlan} from './trials'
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

export async function warmupCheck(result: Answer, plan?: TrialPlan) {
  const grid = result.grids[0]
  if (result.error) return result.error.message
  if (!grid || grid.columns.map(c => c.name).join(',') !== 'product_id,product_name,price,rating') {
    return 'Сравни названия и порядок столбцов с исходным запросом.'
  }
  if (grid.count !== 5) return `Число строк в результате — ${grid.count}. Нужно ровно пять.`
  if (grid.rows.some(row => row[2] === null)) return 'У одного из товаров цена не указана. Можно ли установить, что он стоит не меньше 60?'
  if (grid.rows.some(row => Number(row[2]) < 60)) return 'В результате остались товары дешевле 60. Проверь условие отбора по цене.'
  if (!grid.rows.some(row => Number(row[2]) === 60)) return 'В результате нет товара с ценой 60. Проверь, включает ли условие это значение.'
  if (plan) {
    const issue = await checkTrial(plan.parts[0],0,grid)
    if (issue !== undefined) return issue
  }
  return 'В сборке отсутствует критерий проверки разминки.'
}
