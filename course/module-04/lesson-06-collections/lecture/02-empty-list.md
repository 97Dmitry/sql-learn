# Формат документа и пустой список

## Core Examples

`jsonb_build_object` строит объект из чередующихся ключей и значений. Пустое поле объекта и отсутствующий объект — разные состояния. Сначала исключи синтетическую строку, затем задай контракт отсутствующего списка.

<!-- check:read -->
```sql
SELECT o.order_id, jsonb_agg(p.payment_id ORDER BY p.payment_id) AS raw_ids,
       coalesce(jsonb_agg(jsonb_build_object('id',p.payment_id,'paid',p.paid_at)
                          ORDER BY p.payment_id)
                FILTER (WHERE p.payment_id IS NOT NULL), '[]'::jsonb) AS attempts
FROM orders AS o LEFT JOIN payments AS p USING (order_id)
WHERE o.order_id IN (7,11) GROUP BY o.order_id ORDER BY o.order_id;
```

```text
7 │ [null] │ []
11 │ [10, 11] │ [{"id": 10, "paid": null}, {"id": 11, "paid": "2024-03-24T08:20:00+00:00"}]
```

`jsonb_agg_strict` пропускает SQL-`NULL`, но вызов `jsonb_build_object('id',NULL)` вернул объект. Он останется. Время в JSON выводится текстом, для `timestamptz` существенна зона сеанса. Сравнивать порядок ключей JSONB-объекта как часть интерфейса нельзя; порядок элементов массива существенен.

## Advanced Notes

При `DISTINCT` выражения `ORDER BY` должны совпадать с выражениями списка аргументов агрегата. `array_agg(DISTINCT method ORDER BY paid_at)` двусмысленен: у метода может быть несколько моментов. Сначала определи один момент на значение на отдельном уровне. В PostgreSQL сочетание `DISTINCT` и порядка в одном агрегате — расширение.

<!-- check:read -->
```sql
SELECT array_agg(DISTINCT payment_method ORDER BY payment_method) AS methods,
       array_agg(payment_id ORDER BY payment_id) FILTER (WHERE false) AS missing,
       coalesce(array_agg(payment_id) FILTER (WHERE false), ARRAY[]::bigint[]) AS empty_ids
FROM payments;
```

```text
{bank_transfer,card,cash,wallet} │ ∅ │ {}
```

## Hidden Pitfalls

Пустой массив типа `bigint[]` отличается от массива из одного пропуска. `array_agg` по массивам строит дополнительное измерение и требует совместимых размерностей, без пустых и отсутствующих массивов. Большая группа способна создать очень крупное значение; ограничение числа выданных групп не ограничивает длину каждой.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-06) · [Документация](91-further-reading.md#sources)
