# Строки как результат вызова

## Definitions

`SETOF numeric` — множество значений одного типа с возможными повторами, `SETOF academy.orders` — множество строк известного составного типа. `RETURNS TABLE(...)` позволяет спроектировать проекцию без зависимости клиента от всех столбцов исходной таблицы. Получатель использует вызов в `FROM`.

```sql
BEGIN;
CREATE FUNCTION sandbox.lines_for(p_order bigint)
RETURNS TABLE(item bigint, net numeric) LANGUAGE SQL STABLE
AS $fn$
  SELECT i.order_item_id, i.quantity * i.unit_price - i.line_discount
  FROM academy.order_items AS i WHERE i.order_id = $1
$fn$;
SELECT l.item, l.net FROM sandbox.lines_for(11) AS l ORDER BY l.item;
SELECT count(*) FROM sandbox.lines_for(-1);
ROLLBACK;
```

Тело с долларовым цитированием — строка. При создании возможна предварительная проверка, однако зависимости от объектов внутри такой строки не отслеживаются как у разобранной формы `BEGIN ATOMIC ... END`. Имена выходных столбцов определяет объявление, соответствие идет по позиции. `STABLE` здесь обещает чтение по снимку команды.

## Core Examples

<!-- check:read -->
```sql
SELECT i.order_item_id AS item, i.quantity*i.unit_price-i.line_discount AS net
FROM academy.order_items i WHERE i.order_id=11 ORDER BY item;
```

```text
18 │ 129.90
19 │ 25.50
```

<!-- check:read -->
```sql
SELECT order_id, count(*) AS lines, sum(quantity*unit_price-line_discount) AS total
FROM academy.order_items WHERE order_id IN (11,15) GROUP BY order_id ORDER BY order_id;
```

```text
11 │ 2 │ 155.40
15 │ 2 │ 1569.00
```

## Hidden Pitfalls

Агрегат без группировки в конце тела может создать строку с `NULL` даже без совпадений. При соединении `CROSS JOIN LATERAL` теряет источник с нулем результатов, `LEFT JOIN LATERAL ... ON true` его сохраняет. Различать отсутствие и неизвестное значение помогает непустой ключ факта.

## Advanced Notes

Для некоторых простых SQL-функций планировщик подставляет выражение или табличный запрос в план вызывающего. Проверь `EXPLAIN (VERBOSE, COSTS OFF)` для внешнего фильтра и сравни с непосредственным запросом. `Function Scan`, встроенный фильтр и свернутая константа — разные наблюдения. Наличие `LANGUAGE SQL` не обещает подстановку; важны тело, атрибуты, конфигурация и права. Не доказывай число вызовов по виду исходного текста.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-01) · [Документация](91-further-reading.md#sources)
