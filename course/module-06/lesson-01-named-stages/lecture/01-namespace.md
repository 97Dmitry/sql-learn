# Имена, зависимости и граница команды

## Definitions

Общее табличное выражение (CTE, common table expression) дает имя табличному результату в пределах SQL-команды. Именованное выражение имеет поля и строки. Физической таблицы в схеме из-за объявления `WITH` не возникает.

## Syntax and Forms

`WITH имя [(поля)] AS (запрос), следующее AS (запрос) SELECT ...`. Имена выходных полей следуют из списка запроса либо явного перечня после имени CTE. Запятая отделяет определения. Точка с запятой заканчивает всю команду. Не ставь ее внутри скобок после `SELECT`.

## Logical Model

Строй зависимости от входов к потребителям. Без `RECURSIVE` более позднее имя во время разбора более раннего определения еще недоступно. `RECURSIVE` расширяет видимость имен на весь список, но не разрешает взаимную рекурсию двух CTE в PostgreSQL. Даже при таком префиксе отдельные выражения могут остаться нерекурсивными.

## Core Examples

<!-- check:read -->
```sql
WITH scope(id, customer) AS (
  SELECT order_id, user_id FROM orders WHERE created_at < timestamptz '2024-03-15 00:00+00'
), frequency AS (
  SELECT customer, count(*) AS orders_n FROM scope GROUP BY customer
)
SELECT customer, orders_n, (SELECT sum(orders_n) FROM frequency) AS sample_size
FROM frequency ORDER BY customer;
```

```text
1 │ 2 │ 5
2 │ 1 │ 5
4 │ 1 │ 5
5 │ 1 │ 5
```

Поля `id, customer` получают имена по позиции. `scope` имеет одну строку на заказ. `frequency` меняет единицу учета: одна строка на покупателя с заказом. Сумма частот по непустому промежуточному результату равна числу выбранных заказов.

## Counterexamples and Anti-Patterns

`WITH p AS (SELECT 10 AS limit_price) SELECT price FROM products WHERE price < p.limit_price` не вводит `p` в область имен самого `WHERE`. Добавь источник на этом уровне или получи скалярным подзапросом одно значение. Соединение с параметрами из двух строк удвоит число проверяемых пар, тогда как скалярное чтение сообщит об ошибке.

<!-- check:read -->
```sql
WITH products AS (SELECT 0 AS product_id)
SELECT (SELECT min(product_id) FROM products) AS shadow,
       (SELECT min(product_id) FROM academy.products) AS stored;
```

```text
0 │ 1
```

## Hidden Pitfalls

Неквалифицированное имя CTE способно скрыть одноименную таблицу; для таблицы укажи схему. Не оставляй прежнее имя столбца в коррелированном подзапросе после переименования: оно может разрешиться из внешнего источника без ошибки.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-01) · [Документация](91-further-reading.md#sources)
