# Маска уровня и реальные пропуски

## Core Examples

Для `(a,b)` маска 0 соответствует деталям, 1 — итогу по `a`, 2 — по `b`, 3 — общему. Выражения в аргументах должны совпадать с выражениями группировки данного уровня. Проверять `a IS NULL` для определения итога опасно.

<!-- check:read -->
```sql
SELECT warehouse, kind, grouping(warehouse,kind) AS mask,
       count(*) AS n, sum(delta) AS movement
FROM (VALUES ('A','in',4),(NULL,'in',7),(NULL,'out',-1)) AS e(warehouse,kind,delta)
GROUP BY CUBE(warehouse,kind)
ORDER BY mask, warehouse NULLS LAST, kind NULLS LAST;
```

```text
A │ in │ 0 │ 1 │ 4
∅ │ in │ 0 │ 1 │ 7
∅ │ out │ 0 │ 1 │ -1
A │ ∅ │ 1 │ 1 │ 4
∅ │ ∅ │ 1 │ 2 │ 6
∅ │ in │ 2 │ 2 │ 11
∅ │ out │ 2 │ 1 │ -1
∅ │ ∅ │ 3 │ 3 │ 10
```

При `warehouse IS NULL AND kind IS NULL` видны и подытог неизвестного склада, и общий итог. Оставляй маску в машинном контракте, даже если интерфейс показывает подписи. Замена всех пропусков на строку «Всего» теряет информацию; совпадение этой строки с реальным названием тоже возможно.

<!-- check:read -->
```sql
SELECT grouping(order_status) AS all_statuses, order_status,
       count(*) AS orders, count(DISTINCT user_id) AS users
FROM orders GROUP BY ROLLUP(order_status)
ORDER BY all_statuses, order_status;
```

```text
0 │ cancelled │ 2 │ 2
0 │ delivered │ 7 │ 6
0 │ new │ 6 │ 5
0 │ paid │ 13 │ 7
0 │ processing │ 2 │ 2
0 │ returned │ 1 │ 1
1 │ ∅ │ 31 │ 13
```

Один клиент мог оформить заказы разных статусов. Общая аудитория пересчитывается по всем заказам. Для среднего требуется взвешивание по числу учтенных наблюдений, для количества уникальных клиентов даже суммы и размеров групп недостаточно.

## Advanced Notes

Между несколькими элементами `GROUP BY` образуется произведение наборов. `ROLLUP(a), ROLLUP(a)` порождает повторяющиеся наборы. В PostgreSQL 18 `GROUP BY DISTINCT` убирает одинаковые наборы до вычисления. Обычный `SELECT DISTINCT` после свертки может случайно слить разные уровни с совпадающей проекцией.

<!-- check:read -->
```sql
SELECT a, grouping(a) AS mask, count(*) AS n
FROM (VALUES (1),(2)) AS v(a)
GROUP BY DISTINCT ROLLUP(a), ROLLUP(a) ORDER BY mask, a;
```

```text
1 │ 0 │ 1
2 │ 0 │ 1
∅ │ 1 │ 2
```

## Hidden Pitfalls

Итоговая строка не гарантирована последней. Даже при сортировке отдельных ключей реальные `NULL` могут попадать рядом с итоговыми. Определи внешний порядок с учетом маски. При большом числе измерений `2^n` быстро становится дорогим: выпиши действительно нужные срезы.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-05) · [Документация](91-further-reading.md#sources)
