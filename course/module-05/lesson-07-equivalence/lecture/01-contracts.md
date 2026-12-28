# Нужен факт, пара или представитель

## Definitions

Эквивалентность всегда относится к заданному наблюдению. Равенство во внешнем фильтре требует одинакового множества случаев `TRUE`; в выводимом логическом столбце надо также различать `FALSE` и `UNKNOWN`. У отчета есть состав полей, типы, кратности и иногда обязательный порядок.

## Syntax and Forms

Возьмем контракт: на каждое вхождение заказа вернуть его ключ один раз, если была хотя бы одна попытка в состоянии `captured`. Ключ заказа обязателен. Для проверки `IN` достаточно одного поля, для `EXISTS` — строки-свидетеля. В соединении тоже должен остаться максимум один партнер на ключ.

## Core Examples

<!-- check:read -->
```sql
SELECT o.order_id FROM orders AS o
WHERE o.order_id IN (11,15,17)
  AND o.order_id IN (SELECT p.order_id FROM payments AS p
                     WHERE p.payment_status='captured') ORDER BY 1;
```

```text
11
15
```

<!-- check:read -->
```sql
SELECT o.order_id FROM orders AS o
WHERE o.order_id IN (11,15,17) AND EXISTS (
  SELECT 1 FROM payments AS p
  WHERE p.order_id=o.order_id AND p.payment_status='captured'
) ORDER BY 1;
```

```text
11
15
```

<!-- check:read -->
```sql
SELECT o.order_id FROM orders AS o
JOIN (SELECT DISTINCT order_id FROM payments WHERE payment_status='captured') AS k
  ON k.order_id=o.order_id
WHERE o.order_id IN (11,15,17) ORDER BY 1;
```

```text
11
15
```

<!-- check:read -->
```sql
SELECT o.order_id FROM orders AS o CROSS JOIN LATERAL (
  SELECT 1 AS found FROM payments AS p
  WHERE p.order_id=o.order_id AND p.payment_status='captured' LIMIT 1
) AS witness WHERE o.order_id IN (11,15,17) ORDER BY 1;
```

```text
11
15
```

## Logical Model

Здесь выбор свидетеля ненаблюдаем: он возвращает только константу. При выдаче `amount` или `payment_id` придется определить, какой свидетель нужен, либо отдать все пары. `EXISTS` прямо передает намерение, а `LATERAL` особенно полезен, если появится зависимое правило выбора и потребуются поля выбранной строки.

## Counterexamples and Anti-Patterns

Сырое соединение вернет заказ 15 дважды. Общий `DISTINCT` исправит этот пример с уникальными заказами, но при результате «по строке исходной заявки» уничтожит и законные повторы, если номер заявки не выводится.

<!-- check:read -->
```sql
SELECT i.order_id, count(*) AS after_join,
       count(DISTINCT i.order_item_id) AS original_items
FROM order_items AS i JOIN payments AS p ON p.order_id=i.order_id
WHERE i.order_id IN (11,15) AND p.payment_status='captured'
GROUP BY i.order_id ORDER BY i.order_id;
```

```text
11 │ 2 │ 2
15 │ 4 │ 2
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-07) · [Документация](91-further-reading.md#sources)
