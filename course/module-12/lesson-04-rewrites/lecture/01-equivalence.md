# Когда разбиение условия меняет ответ

## Definitions

Эталон — результат при одном и том же снимке данных и параметрах. Сравнить только число строк, сумму или набор первичных ключей недостаточно: два результата могут иметь разные значения либо разную кратность. Для совместимых типов проверь обе разности `EXCEPT ALL` всех выходных полей. Типы, имена, ограничения порядка и особенно `LIMIT` проверь отдельно.

## Syntax and Forms

Сопоставим признаки наличия скидки № 3 и принадлежности покупателю 2. Пересечение истинных условий порождает повтор при простом сложении ветвей. Когда скидки нет, сравнение с номером возвращает неизвестность.

## Core Examples

<!-- check:read -->
```sql
SELECT order_id, discount_id=3 AS p, user_id=2 AS q,
       (discount_id=3) IS NOT TRUE AS allowed_in_second
FROM academy.orders WHERE discount_id=3 OR user_id=2 ORDER BY order_id;
```

```text
2 │ ∅ │ t │ t
5 │ t │ f │ f
8 │ t │ t │ f
17 │ ∅ │ t │ t
18 │ t │ f │ f
21 │ ∅ │ t │ t
29 │ ∅ │ t │ t
```

<!-- check:read -->
```sql
WITH base AS (SELECT order_id, user_id, discount_id=3 AS p, user_id=2 AS q FROM academy.orders),
a AS (SELECT user_id FROM base WHERE p OR q),
b AS (SELECT user_id FROM base WHERE p UNION ALL SELECT user_id FROM base WHERE q AND p IS NOT TRUE)
SELECT (SELECT count(*) FROM (TABLE a EXCEPT ALL TABLE b) AS ab) AS missing,
       (SELECT count(*) FROM (TABLE b EXCEPT ALL TABLE a) AS ba) AS extra;
```

```text
0 │ 0
```

## Counterexamples and Anti-Patterns

`UNION` удалит и повторы разных заказов одного пользователя. `NOT p` пропустит нужный случай `p IS NULL`. Повторное вычисление нестабильного предиката, например `random()`, разрушает доказательство. Заодно две ветви могут оказаться дороже одного прохода или `BitmapOr`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-04) · [Документация](91-further-reading.md#sources)
