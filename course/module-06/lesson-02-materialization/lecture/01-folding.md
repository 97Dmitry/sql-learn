# Условия встраивания в основной запрос

## Definitions

Встраивание позволяет планировщику рассматривать выражение совместно с внешней частью. При материализации есть отдельный производитель строк и потребители его результата внутри команды. Отдельный расчет не создает постоянного объекта и не гарантирует, что понадобятся все строки.

## Syntax and Forms

`WITH q AS MATERIALIZED (...)` требует отдельного расчета для используемого выражения. `AS NOT MATERIALIZED (...)` позволяет совместную оптимизацию даже при нескольких ссылках, когда это допустимо. До PostgreSQL 12 CTE служили границей оптимизации; оба указания относятся к PostgreSQL, доступному в этом курсе.

## Logical Model

Для безопасного встраивания проверяй нерекурсивный обычный `SELECT` без `VOLATILE` и без блокировок строк. В документации `NOT MATERIALIZED` игнорируется у рекурсивных и не свободных от побочных эффектов выражений. Даже при встраивании перенос фильтра сквозь `LIMIT`, агрегацию или внешнее соединение допустим только при сохранении смысла.

## Core Examples

<!-- check:read -->
```sql
WITH q AS MATERIALIZED (SELECT order_id,user_id FROM orders)
SELECT order_id FROM q WHERE user_id=2 ORDER BY order_id;
```

```text
2
8
17
21
29
```

<!-- check:read -->
```sql
WITH q AS NOT MATERIALIZED (SELECT order_id,user_id FROM orders)
SELECT order_id FROM q WHERE user_id=2 ORDER BY order_id;
```

```text
2
8
17
21
29
```

Обе выборки имеют одинаковый математический результат. Чтобы увидеть разницу, запросим структуру без оценок стоимости и без финальной сортировки, которая здесь отвлекала бы от места фильтра.

```sql
EXPLAIN (COSTS OFF)
WITH p AS MATERIALIZED (SELECT order_id,user_id FROM orders)
SELECT order_id FROM p WHERE user_id=2;
```

```text
CTE Scan on p
  Filter: (user_id = 2)
  CTE p
    ->  Seq Scan on orders
```

```sql
EXPLAIN (COSTS OFF)
WITH p AS (SELECT order_id,user_id FROM orders)
SELECT order_id FROM p WHERE user_id=2;
```

```text
Seq Scan on orders
  Filter: (user_id = 2)
```

Снимки с учебного экземпляра PostgreSQL 18.7. В первом плане стрелка ведет к чтению всей основы без ограничения по покупателю; проверка находится на чтении CTE. Во втором ограничение уже относится к чтению `orders`. Доступ к базовой таблице в другой среде может отличаться. План читают от дочерних узлов к потребителям, отступы задают вложенность.

## Counterexamples and Anti-Patterns

Узел `Materialize` может возникать и без `WITH`, например для повторных чтений части соединения. Само слово не доказывает отдельный расчет данного CTE. Ищи связку имени производителя и `CTE Scan`, проверяй условия на источнике и снаружи.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-02) · [Документация](91-further-reading.md#sources)
