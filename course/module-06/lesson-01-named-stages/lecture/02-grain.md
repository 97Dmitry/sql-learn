# Сверка двух независимых потоков

## Definitions

Мера — величина с единицей измерения и областью суммирования. Для продажи различай количество штук, цену одной штуки и скидку всей строки. Для платежа разделяй сумму попытки и сумму выбранных состояний. Заказы разных валют нельзя молча сложить.

## Core Examples

<!-- check:read -->
```sql
WITH lines AS (
  SELECT order_id, sum(quantity * unit_price - line_discount) AS goods
  FROM order_items GROUP BY order_id
), captures AS (
  SELECT order_id, count(*) AS n, sum(amount) AS amount
  FROM payments WHERE payment_status='captured' GROUP BY order_id
)
SELECT o.order_id, o.currency_code, l.goods, coalesce(c.n,0) AS captures_n,
       c.amount, l.goods-coalesce(c.amount,0) AS difference
FROM orders AS o LEFT JOIN lines AS l USING(order_id)
LEFT JOIN captures AS c USING(order_id)
WHERE o.order_id IN (7,11,15) ORDER BY 1;
```

```text
7 │ USD │ 899.00 │ 0 │ ∅ │ 899.00
11 │ USD │ 155.40 │ 1 │ 155.40 │ 0.00
15 │ USD │ 1569.00 │ 2 │ 1569.00 │ 0.00
```

Основа — заказы, поэтому строка 7 видна. У отсутствующего списания нет измеренной суммы, но вклад в арифметическую разность по нашему договору нулевой. При отсутствии позиций `goods` остается неизвестной. Расчет игнорирует налоги, доставку, другие состояния и возвраты: это точная граница метрики, разность нельзя автоматически называть долгом.

## Advanced Notes

Сверяй выражения по отдельности, временно заменяя последний `SELECT` проверкой их ключей и сумм. Для одной строки на ключ запрос `GROUP BY key HAVING count(*) > 1` должен быть пустым; он не обнаруживает отсутствие ключей, для этого проверь направленную разность. При пустом источнике контрольную сумму и число фактов проверяй раздельно.

<!-- check:read -->
```sql
WITH lines AS (SELECT order_id, sum(quantity) AS units FROM order_items GROUP BY order_id)
SELECT (SELECT sum(quantity) FROM order_items) AS before,
       (SELECT sum(units) FROM lines) AS after,
       (SELECT count(*) FROM lines) AS represented;
```

```text
45 │ 45 │ 19
```

## Counterexamples and Anti-Patterns

Оборачивание уже размноженных строк в отдельное имя не меняет сумму. У `sum(DISTINCT amount)` своя единица различия — числовое значение, поэтому два законных равных платежа становятся одним.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-01) · [Документация](91-further-reading.md#sources)
