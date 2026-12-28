# Изменчивость и снимок

## Definitions

Это контракт автора с оптимизатором. По умолчанию используется `VOLATILE`. Для функций, меняющих состояние, это обязательный выбор. Стабильность допускает чтение таблиц и параметров среды, если соответствующий результат фиксирован для команды. Неизменность исключает скрытую зависимость от содержимого таблицы, времени или настройки вроде `TimeZone`.

## Syntax and Forms

Атрибут задают в определении без знака равенства. В разных строках `pg_proc` одному имени могут соответствовать разные контракты. Уточняй типы аргументов через `regprocedure`.

## Core Examples

<!-- check:read -->
```sql
SELECT p.oid::regprocedure AS f, p.provolatile, p.proisstrict, p.proparallel
FROM pg_proc p WHERE p.oid IN ('abs(integer)'::regprocedure,'now()'::regprocedure,
  'clock_timestamp()'::regprocedure) ORDER BY p.proname;
```

```text
abs(integer) │ i │ t │ s
clock_timestamp() │ v │ t │ s
now() │ s │ t │ s
```

## Logical Model

В SQL и PL/pgSQL `STABLE` и `IMMUTABLE` используют снимок в начале вызывающей команды, а `VOLATILE` получает свежий снимок для каждого исполняемого внутри запроса с учетом уровня изоляции. Это важно и внутри одной изменяющей команды: собственные изменения могут быть видны по-разному. `now()` еще сильнее: фиксирует начало транзакции. Два случайно равных результата часов ничего не доказывают.

```sql
BEGIN;
CREATE FUNCTION sandbox.tax_part(p numeric) RETURNS numeric
LANGUAGE SQL IMMUTABLE STRICT PARALLEL SAFE RETURN round(p * 0.2, 2);
EXPLAIN (VERBOSE, COSTS OFF) SELECT sandbox.tax_part(25);
SELECT sandbox.tax_part(NULL), sandbox.tax_part(25);
ROLLBACK;
```

Для `25` ожидается `5.00`, для пропуска — `NULL`. Оптимизатор может свернуть вызов с константой уже при планировании. Сопоставь `Output` с выражением на столбце. Возможность предварительного вычисления не задает обязательную форму плана.

## Counterexamples and Anti-Patterns

Локальная дата момента `timestamptz` зависит от зоны сеанса. Считать ее чистой функцией только момента нельзя: скрытый вход виден, если явно подставить две зоны. Пометка обертки `IMMUTABLE` не устраняет зависимость; результат сохраненного плана или индексный ключ может устареть.

<!-- check:read -->
```sql
SELECT z, (t AT TIME ZONE z)::date AS day
FROM (VALUES ('UTC'),('Asia/Omsk')) v(z)
CROSS JOIN (VALUES (timestamptz '2024-04-01 20:30+00')) e(t) ORDER BY z COLLATE "C";
```

```text
Asia/Omsk │ 2024-04-02
UTC │ 2024-04-01
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-02) · [Документация](91-further-reading.md#sources)
