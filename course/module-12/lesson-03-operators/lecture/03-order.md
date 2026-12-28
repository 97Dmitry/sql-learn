# Сортировка, группировка и окна

## Definitions

Полный `Sort` обычно читает весь вход до выдачи. `top-N heapsort` уменьшает память для отбора начала, но все равно должен увидеть кандидатов. `Incremental Sort` при наличии `Presorted Key` досортировывает группы по недостающим ключам и может выдать первые группы раньше.

```sql
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT order_status, count(*) AS n
FROM academy.orders GROUP BY order_status ORDER BY n DESC, order_status LIMIT 3;
```

## Core Examples

Наблюдение одной инициализации: `Seq Scan` выдал 31 строку, `HashAggregate` собрал 6 групп в одном пакете, `Sort` применил `quicksort` (25 kB), `Limit` взял 3. Сам `Sort` показал 3 выходных строки: родитель не попросил остальных. Это не доказывает сортировку только трех исходных групп.

<!-- check:read -->
```sql
SELECT order_status, count(*) AS n FROM academy.orders
GROUP BY order_status ORDER BY n DESC, order_status LIMIT 3;
```

```text
paid │ 13
delivered │ 7
new │ 6
```

```sql
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT product_id, category_id,
       row_number() OVER (PARTITION BY category_id ORDER BY price DESC, product_id)
FROM academy.products ORDER BY category_id, price DESC, product_id;
```

## Hidden Pitfalls

В измерении `WindowAgg` получил 18 строк после `Sort`, максимальное хранилище узла — 17 kB. При другом наборе функций часть раздела может потребоваться целиком, например ради последней строки. Несколько несовместимых порядков могут потребовать нескольких сортировок. Итоговый `ORDER BY` проверяй независимо от порядка внутри `OVER`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-03) · [Документация](91-further-reading.md#sources)
