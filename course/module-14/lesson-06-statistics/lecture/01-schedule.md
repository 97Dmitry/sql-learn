# Запаздывание статистики и порог анализа

## Definitions

`ANALYZE` собирает сведения для планировщика и обновляет оценки размеров. Обычная очистка не эквивалентна сбору распределений. `VACUUM (ANALYZE)` объединяет обе задачи. В `pg_stat_user_tables` для диагностики нужны `n_mod_since_analyze`, `last_analyze`, `last_autoanalyze` и размеры. Это приближения; `NULL` даты после сброса статистики не доказывает, что таблицу никогда не анализировали.

## Syntax and Forms

Под владельцем собственной лабораторной таблицы возможен `ANALYZE sandbox.events (state, channel)` для названных столбцов или `ANALYZE sandbox.events` для всей таблицы. Для объектов `academy` выполняй только наблюдения.

```sql
SELECT t.relname,c.reltuples,t.n_mod_since_analyze,t.last_analyze,t.last_autoanalyze,
       c.reloptions FROM pg_stat_user_tables t JOIN pg_class c ON c.oid=t.relid
WHERE t.schemaname='academy' ORDER BY t.relname;
```

## Logical Model

При базе 50, масштабе 0.1 и миллионе строк порог 100050. Переписывание всего 3000 строк может увеличить частоту редкого значения в десятки раз. Пока планировщик полагается на прежнюю выборку, ожидание порога имеет цену.

## Core Examples

<!-- check:read -->
```sql
WITH sample(n,old_rare,changed) AS (VALUES (1000000,100,3000),(1000000,300000,3000))
SELECT old_rare, round((old_rare+changed)::numeric/old_rare,2) AS ratio,
       changed > 50 + 0.1*n AS eligible FROM sample ORDER BY old_rare;
```

```text
100 │ 31.00 │ f
300000 │ 1.01 │ f
```

## Counterexamples and Anti-Patterns

Равное количество изменений у двух таблиц не означает равную ошибку оценки. `n_mod_since_analyze` ничего не говорит о том, какие значения поменялись, и не является счетчиком различных затронутых ключей.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-06) · [Документация](91-further-reading.md#sources)
