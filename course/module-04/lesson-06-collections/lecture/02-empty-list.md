# Пустой массив и массив с неизвестным значением

У заказа 7 нет попыток оплаты, а у заказа 11 есть попытка с неизвестной датой. После `LEFT JOIN` в обоих случаях встретится `NULL` в `paid_at`. Различить их можно по `payment_id`: у существующей попытки он всегда известен.

Сравни массив идентификаторов без фильтра с массивом объектов. `jsonb_build_object` принимает поочерёдно имя поля и его значение. `FILTER` исключает строку без платежа, а `coalesce` заменяет отсутствующий результат агрегата пустым массивом.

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

Для заказа 7 первый агрегат получил одну строку с `NULL`, поэтому в массиве один элемент `[null]`. Второй агрегат после фильтра не получил ни одной строки и вернул SQL-`NULL`. Замена дала `[]`. Для заказа 11 в массиве два объекта: в первом ключ `paid` есть, хотя дата неизвестна.

`jsonb_agg_strict` пропускает SQL-`NULL`, но `jsonb_build_object('id',NULL)` возвращает объект, а `'null'::jsonb` обозначает значение JSON. Оба останутся в массиве. При преобразовании `timestamptz` в текст JSON учитывается часовой пояс сеанса. При сравнении результатов учитывай порядок элементов массива; порядок ключей объекта JSONB несущественен.

## Как упорядочить массив без повторов

PostgreSQL позволяет сочетать `DISTINCT` и `ORDER BY` внутри агрегата. Это расширение SQL. Каждое выражение сортировки должно присутствовать среди аргументов. В `array_agg(DISTINCT payment_method ORDER BY paid_at)` у одного способа оплаты может быть несколько дат. Запрос будет отклонён: какую дату взять для сортировки, не определено. Чтобы упорядочить способы по первой оплате, сначала вычисли по одной дате на способ на отдельном уровне запроса.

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

В первом столбце каждый способ оплаты встречается один раз. Во втором и третьем фильтр исключил все платежи. Во втором результате стоит SQL-`NULL`, в третьем `ARRAY[]::bigint[]` даёт массив длины 0. Для сравнения, `cardinality(ARRAY[NULL]::bigint[])` равно 1. У JSONB-массива число элементов показывает `jsonb_array_length`.

## Массивы в качестве аргументов

Если аргументы `array_agg` сами являются массивами, функция добавляет измерение. Например, из двух одномерных массивов по три элемента получится двумерный массив размера 2 × 3. Размерности и границы должны быть совместимы, пустые массивы и SQL-`NULL` в этой форме недопустимы. При любом типе элементов следи за размером группы: `LIMIT` на число строк результата не ограничивает длину массива в каждой строке.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-06) · [Документация](91-further-reading.md#источники)
