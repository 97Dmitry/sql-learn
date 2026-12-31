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
  clock?: boolean
  events?: boolean
  adapt?: boolean
  equal?: number[]
  ignoreNames?: boolean
  controlKeys?: number[]
}
export type TrialPlan = {version: string; skill: string; parts: TrialPart[]}

export const inputs = [
  {title:'Исходные данные', instruction:'Используй исходный набор academy.'},
  {title:'Повторы и границы', instruction:'У двух пользователей одно имя. Два новых товара стоят по 60. У заказа CASE-1 две позиции и два платежа по 60, а у CASE-2 нет ни позиций, ни платежей. Оба заказа созданы в один момент.'},
  {title:'Пропуски и пустые таблицы', instruction:'В returns нет строк. У заказов с нечётным order_id нет платежей, у заказов с чётным нет позиций. У первых четырёх товаров нет рейтинга. Заказы 24–26 перенесены на 1 апреля 2024 года, 00:00 UTC.'},
]
