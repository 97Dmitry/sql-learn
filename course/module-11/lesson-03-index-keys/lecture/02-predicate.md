# Когда достаточно части строк

## Definitions

`CREATE INDEX ... WHERE условие` хранит записи только при `TRUE`. В `academy` ограничение «не более одного основного адреса на пользователя» обеспечено условной уникальностью. Несколько неосновных адресов не конфликтуют, наличие хотя бы одного основного из этого не следует.

## Core Examples

<!-- check:read -->
```sql
SELECT indisunique,pg_get_expr(indpred,indrelid) AS predicate
FROM pg_index WHERE indexrelid='academy.idx_addresses_one_primary_per_user'::regclass;
```

```text
t │ is_primary
```

```sql
BEGIN;
CREATE INDEX events_fail ON sandbox.events (account_id, occurred_at DESC)
WHERE state='failed';
EXPLAIN SELECT account_id,occurred_at FROM sandbox.events
WHERE account_id=42 AND state='failed' ORDER BY occurred_at DESC;
EXPLAIN SELECT account_id,occurred_at FROM sandbox.events
WHERE account_id=42 AND state<>'ok' ORDER BY occurred_at DESC;
ROLLBACK;
```

## Logical Model

Во втором запросе нужны также `pending`. Прочитать все ответы только из `events_fail` было бы логической ошибкой. Даже при истинности импликации сервер распознает лишь некоторые преобразования, например простые неравенства; сложную теорему об эквивалентности условий он не доказывает.

## Advanced Notes

Подготовленный запрос с `state=$1` может получить индивидуальный план, учитывающий конкретное значение, или общий план, корректный для любого `$1`. Одного параметра в общем плане для доказательства `state='failed'` недостаточно. Параметр **счета** при явном постоянном `state='failed'` такому доказательству не мешает. Проверь оба варианта без создания подготовленного объекта: `EXPLAIN (GENERIC_PLAN) SELECT event_id FROM sandbox.events WHERE state=$1::text;`. Для `GENERIC_PLAN` нельзя одновременно требовать `ANALYZE`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-03) · [Документация](91-further-reading.md#sources)
