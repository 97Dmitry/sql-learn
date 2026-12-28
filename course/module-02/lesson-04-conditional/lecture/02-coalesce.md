# Подстановка COALESCE и снятие маркера NULLIF

## Definitions

Подстановка задает приоритет источников. Пустая строка и ноль известны, и следующий источник при них не выбирается. Снятие маркера полезно только тогда, когда контракт обозначает конкретное значение как отсутствие данных.

## Syntax and Forms

`COALESCE(primary_value, fallback, default_value)` требует общего типа; вычисление останавливается на первом известном. `NULLIF(a,b)` требует применимого оператора `=`. Совместно с `btrim` можно отличить пустую подпись от полезной строки.

## Core Examples

<!-- check:read -->
```sql
SELECT raw, coalesce(raw, 'нет') AS unchanged,
       coalesce(nullif(btrim(raw), ''), 'нет') AS for_screen
FROM (VALUES (1,NULL::text),(2,'  '),(3,' 0 ')) AS v(n,raw) ORDER BY n;
```

```text
∅ │ нет │ нет
   │    │ нет
 0  │  0  │ 0
```

<!-- check:read -->
```sql
SELECT d, 12.0 / nullif(d, 0) AS ratio,
       pg_typeof(nullif(1, 2.2)) AS promoted
FROM (VALUES (1,3),(2,0),(3,NULL)) AS v(n,d) ORDER BY n;
```

```text
3 │ 4.0000000000000000 │ numeric
0 │ ∅ │ numeric
∅ │ ∅ │ numeric
```

`NULLIF(1,2.2)` сравнивает в `numeric`, поэтому и первый операнд уже `numeric`. Нулевой и неизвестный делитель в примере оба дают неопределенное частное. Отдельный столбец причины сохранит различие.

## Counterexamples and Anti-Patterns

`coalesce(cost_price,0)` в расчете маржи делает неизвестную себестоимость бесплатной. В пользовательской подписи подстановка разумна, но хранить получившийся текст как первичный показатель нельзя. `COALESCE` в списке `SELECT` не создаст строку, если `WHERE` исключил все входы.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-04) · [Документация](91-further-reading.md#sources)
