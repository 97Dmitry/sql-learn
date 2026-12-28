# Один представитель и несколько победителей

## Definitions

Дедупликация определяет отношение эквивалентности и правило выбора представителя. Для истории цен можно принять ключом версии пару `(product_id,valid_from)` и считать исправлением запись с большим идентификатором. Для воспроизведения изменений это уже потеря информации: в исходном журнале были обе записи.

## Syntax and Forms

В PostgreSQL `DISTINCT ON (ключ)` согласуют с левой частью `ORDER BY`, далее задают приоритет. Для нескольких победителей вычисляют номер или место на одном уровне и применяют порог на следующем. Для отбора последних записей на дату условие доступности версии относится к входу ранжирования.

## Core Examples

<!-- check:read -->
```sql
SELECT DISTINCT ON (product_id,valid_from) product_id,valid_from,price_history_id,price
FROM price_history WHERE product_id=10
ORDER BY product_id,valid_from,price_history_id DESC;
```

```text
10 │ 2024-02-11 18:00:00+00 │ 9 │ 349.00
10 │ 2024-03-19 18:00:00+00 │ 16 │ 315.00
```

<!-- check:read -->
```sql
WITH ranked AS (
  SELECT product_id,valid_from,price_history_id,price,
         row_number() OVER (PARTITION BY product_id ORDER BY valid_from DESC,price_history_id DESC) AS pos,
         dense_rank() OVER (PARTITION BY product_id ORDER BY valid_from DESC) AS moment_no
  FROM price_history WHERE product_id=10
) SELECT price_history_id,price,pos,moment_no FROM ranked WHERE moment_no<=2 ORDER BY pos;
```

```text
16 │ 315.00 │ 1 │ 1
10 │ 320.00 │ 2 │ 1
9 │ 349.00 │ 3 │ 2
```

Во втором результате есть три записи за два различных момента. Для двух принятых версий пришлось бы сначала выбрать представителя каждого момента. Ограничив сырые строки двумя, можно потерять второй момент целиком.

## Counterexamples and Anti-Patterns

Удаление одинаковых `(order_id,amount)` платежей уничтожает законные повторные попытки. Если необходима дедупликация доставки, договор должен задавать устойчивый ключ сообщения и реакцию на конфликт содержимого. Оконная функция выявляет такие случаи, но не делает произвольную версию правильной.

[Оглавление](README.md) · [Правила урока](../../../reference/module-07.md#урок-07) · [Документация](91-further-reading.md#sources)
