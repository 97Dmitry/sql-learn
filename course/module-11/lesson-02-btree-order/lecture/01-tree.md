# Путь к упорядоченному диапазону

## Definitions

B-tree PostgreSQL — сбалансированное дерево. Внутренние страницы разделяют интервалы ключей, на листьях находятся ключи и ссылки на версии, соседние страницы связаны. Для диапазона можно спуститься к границе и идти по листьям. Операторный класс задает сравнения и порядок конкретного типа. Для текста учитывай еще и collation.

## Syntax and Forms

Подходят равенства, интервалы `<`, `<=`, `>=`, `>`, проверки `IS NULL` и `IS NOT NULL` с соответствующими операторными классами. Для шаблона с фиксированным началом возможны ограничения по диапазону; при локализованной сортировке могут понадобиться `text_pattern_ops` и согласованное выражение. Произвольную подстроку в середине таким диапазоном не изолировать.

```sql
BEGIN;
CREATE INDEX events_when ON sandbox.events (occurred_at DESC, event_id DESC);
EXPLAIN (COSTS OFF)
SELECT event_id,occurred_at FROM sandbox.events
WHERE occurred_at < timestamptz '2024-02-01 00:00+00'
ORDER BY occurred_at DESC,event_id DESC LIMIT 12;
ROLLBACK;
```

## Logical Model

Без `ANALYZE` команда `EXPLAIN` показывает план без исполнения самой выборки. Найди путь под `Limit`: есть ли `Sort`, какое имя индекса приведено, есть ли `Backward`? `Index Cond` относится к отбору при доступе, `Filter` может отсеивать уже полученных кандидатов. Выбор пути определяет планировщик по оценке стоимости, `CREATE INDEX` лишь открывает вариант. Обычный `Bitmap Heap Scan` порядок ключа не сохраняет.

Для `(a ASC NULLS LAST, b DESC NULLS FIRST)` обратный ход дает `(a DESC NULLS FIRST, b ASC NULLS LAST)`. Если `a` зафиксирован одним значением равенства, его направление в этой выборке несущественно. При нескольких значениях `a` глобальный порядок только по `b` уже не следует из индекса.

## Core Examples

<!-- check:read -->
```sql
SELECT order_id,user_id,created_at FROM academy.orders
WHERE user_id=1 ORDER BY created_at DESC,order_id DESC LIMIT 2;
```

```text
16 │ 1 │ 2024-04-05 05:10:00+00
5 │ 1 │ 2024-03-12 05:11:00+00
```

## Counterexamples and Anti-Patterns

У `idx_orders_user_id_created_at` ключи `user_id, created_at`. На срезе одного клиента он может дать упорядоченность по времени; нужного порядка `order_id` при ничьей он не гарантирует. Даже если адреса в листьях сейчас согласованы с номерами заказов, бизнес-правило требует явного ключа. Знакомый `ORDER BY` нельзя удалять после создания индекса.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-02) · [Документация](91-further-reading.md#sources)
