# Сколько страниц можно пропустить

## Definitions

Для линейно упорядоченного времени типовая сводка — минимум и максимум. Если у окна нет ни одной общей точки с интервалом от минимума до максимума, блоки можно отбросить. При любом пересечении их придется проверить: между крайними значениями возможны разрывы. Новые диапазоны без сводки приходится считать потенциально подходящими. BRIN особенно полезен, когда близкие по значению записи лежат рядом.

## Core Examples

<!-- check:read -->
```sql
WITH blocks(b,lo,hi) AS (VALUES (1,1,20),(2,21,40),(3,41,60),(4,1,60))
SELECT b, lo<=30 AND hi>=25 AS candidate FROM blocks ORDER BY b;
```

```text
1 │ f
2 │ t
3 │ f
4 │ t
```

```sql
BEGIN;
CREATE INDEX events_time_brin ON sandbox.events USING brin (occurred_at)
WITH (pages_per_range=32);
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT count(*) FROM sandbox.events
WHERE occurred_at>=timestamptz '2024-03-01 10:00+00'
  AND occurred_at<timestamptz '2024-03-01 11:00+00';
ROLLBACK;
```

## Hidden Pitfalls

Протокол сравнения: проверь упорядоченный вход 08.07; при достаточном ресурсе в другой откатываемой транзакции создай собственную копию `CREATE TABLE sandbox.scattered AS SELECT event_id, occurred_at FROM sandbox.events ORDER BY event_id % 997, event_id;`. Для честного сравнения подготовь тем же способом вторую копию той же ширины с порядком по номеру. На каждой после `ANALYZE` проверь одинаковые окна и определения индекса. Фиксируй при наличии `Rows Removed by Index Recheck` и `Heap Blocks: lossy` — число отброшенных при перепроверке строк и блоков с неточным набором кандидатов соответственно. Новый порядок чтения все равно задается `ORDER BY`.

В варианте minmax один далекий выброс может растянуть интервал. Существуют классы minmax-multi с несколькими интервалами. Качество сводок и селективность запроса оценивай раздельно. Редкая дата на физически перемешанных страницах может не дать экономии.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-04) · [Документация](91-further-reading.md#sources)
