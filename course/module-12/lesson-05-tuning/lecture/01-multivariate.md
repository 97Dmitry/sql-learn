# Зависимые условия в одной таблице

## Definitions

Гистограммы отдельных столбцов теряют совместное распределение. `CREATE STATISTICS` задает, какие сочетания изучать в одном отношении. Статистика не обеспечивает ограничений целостности, не заменяет индекс и в PostgreSQL 18 не применяется непосредственно для оценки селективности условий соединения между таблицами.

## Syntax and Forms

Владелец собственной `sandbox.events` из [08.07](../../../module-08/lesson-07-data-generator/lecture/03-contract.md) сначала сверяет вход и отсутствие объекта с выбранным именем через `pg_statistic_ext`. Пример — один эксперимент. Для контрольного опыта повтори анализ без новой статистики: случайная выборка сама по себе меняет оценку.

```sql
SELECT stxname FROM pg_statistic_ext WHERE stxnamespace='sandbox'::regnamespace;
-- Только при свободном имени и проверенном исходном наборе:
BEGIN;
EXPLAIN SELECT event_id FROM sandbox.events WHERE state='ok' AND channel='web';
CREATE STATISTICS sandbox.events_pair (mcv) ON state, channel FROM sandbox.events;
ANALYZE sandbox.events;
SELECT statistics_name, kinds, most_common_freqs, most_common_base_freqs
FROM pg_stats_ext WHERE schemaname='sandbox' AND tablename='events';
EXPLAIN SELECT event_id FROM sandbox.events WHERE state='ok' AND channel='web';
ROLLBACK;
```

## Logical Model

`most_common_freqs` оценивает совместную встречаемость, `most_common_base_freqs` — расчет при независимости. Для частой пары ожидаем расхождение. Зависимость `state → channel` полезна для ограниченного класса сравнений с константой (простое равенство, перечень констант `IN`); она не обязана распознать противоречащую пару. Для числа групп `GROUP BY state, channel` нужна оценка числа комбинаций. Не смешивай ее с долей строк.

## Core Examples

<!-- check:read -->
```sql
WITH f(s,c,n) AS (VALUES ('ok','web',160000),('pending','app',38000),('failed','app',2000))
SELECT count(DISTINCT s)*count(DISTINCT c) AS product_of_counts,
       count(DISTINCT (s,c)) AS combinations, sum(n) AS sample_size FROM f;
```

```text
6 │ 3 │ 200000
```

## Counterexamples and Anti-Patterns

Если замедление вызвано чтением почти всей таблицы с широкой проекцией, точная оценка доли может оставить план прежним. Не создавай статистику на всех комбинациях: растут затраты анализа, каталога и планирования. Откат опыта не возвращает состояние кэша и время.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-05) · [Документация](91-further-reading.md#sources)
