# На что ссылается строка

## Definitions

Внешний ключ — требование к кортежу значений ссылающейся таблицы. Каждой подлежащей проверке комбинации должна соответствовать строка цели. Сама ссылка не запрещает многим строкам указывать на одну цель и не требует, чтобы у родителя вообще были дети.

## Syntax and Forms

`FOREIGN KEY (a,b) REFERENCES схема.родитель (x,y) [MATCH FULL]`. Соответствие позиционное. Если список цели опущен, берется первичный ключ. Для обычного случая явная цель — столбцы неоткладываемого `UNIQUE` или `PRIMARY KEY` либо подходящего уникального индекса без предиката. Частичная уникальность только активных строк не годится.

## Logical Model

Пусть номер адреса локален в магазине. Проверки «магазин существует» и «адрес где-то существует» независимо допускают чужую пару. Даже глобально уникальный `address_id` доказывает только существование адреса, если владелец в ссылке не участвует. Для допуска по паре нужно соответствующее ограничение цели.

```sql
BEGIN;
CREATE TABLE sandbox.point (
    shop int, code int, PRIMARY KEY (shop,code)
);
CREATE TABLE sandbox.route (
    id int PRIMARY KEY, shop int, dest int,
    CONSTRAINT valid_point FOREIGN KEY(shop,dest)
      REFERENCES sandbox.point(shop,code) MATCH FULL
);
INSERT INTO sandbox.point VALUES (1,9),(2,8);
INSERT INTO sandbox.route VALUES (10,1,9),(11,NULL,NULL);
-- По отдельности дадут 23503: (12,2,9) и (13,2,NULL).
SELECT id,shop,dest FROM sandbox.route ORDER BY id;
ROLLBACK;
```

## Core Examples

Обычный `MATCH SIMPLE` пропускает смешанную пару без проверки цели. `MATCH FULL` допускает пустую ссылку целиком или проверяет полностью заполненную; смесь запрещена. Если владелец обязателен, а место нет, проверь, можно ли оставить владельца при отсутствии места. Потребуется самостоятельная защита связи владельца.

<!-- check:read -->
```sql
SELECT shop, dest, shop IS NULL OR dest IS NULL AS simple_skips,
       (shop IS NULL) <> (dest IS NULL) AS full_rejects_mixed
FROM (VALUES (1,9),(1,NULL),(NULL,9),(NULL,NULL)) p(shop,dest)
ORDER BY shop NULLS LAST,dest NULLS LAST;
```

```text
1 │ 9 │ f │ f
1 │ ∅ │ t │ t
∅ │ 9 │ t │ t
∅ │ ∅ │ t │ f
```

## Counterexamples and Anti-Patterns

Удаление всех «осиротевших» строк по результату `LEFT JOIN ... WHERE родитель.id IS NULL` захватит и законные пустые ссылки. В аудите отделяй обязательность, частичное заполнение и отсутствие соответствия.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-03) · [Документация](91-further-reading.md#sources)
