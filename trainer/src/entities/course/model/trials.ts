export type ResultRule = {
  columns: string[]
  count: number
  bags: string[]
  decimal?: number[]
  keys?: number[]
  orders?: string[]
}

export type TrialInput = {
  title: string
  instruction: string
  proof?: string[]
  rules?: (ResultRule | Pick<ResultRule, 'columns'|'count'>)[]
}

export type TrialPart = {
  kind: 'rows' | 'reason' | 'lab'
  label: string
  criteria: string
  inputs: TrialInput[]
  optional?: boolean
  clock?: boolean
  events?: boolean
  adapt?: boolean
  equal?: number[]
  ignoreNames?: boolean
  controlKeys?: number[]
}
export type TrialPlan = {version: string; skill: string; parts: TrialPart[]}

export const inputs = [
  {title:'Исходные данные', instruction:'Выполни запрос на исходных данных схемы academy.'},
  {title:'Повторы и границы', instruction:'У двух пользователей совпадают имя и фамилия. Два новых товара стоят по 60. Заказы CASE-1 и CASE-2 оформлены одновременно. У первого две позиции и два платежа по 60, у второго нет ни позиций, ни платежей.'},
  {title:'Пропуски и пустые таблицы', instruction:'Таблица returns пуста. У заказов с нечётным order_id нет платежей. У заказов с чётным order_id нет позиций. У товаров с product_id от 1 до 4 рейтинг не указан. У заказов с order_id от 24 до 26 одно время создания — 1 апреля 2024 года, 00:00 UTC.'},
]
