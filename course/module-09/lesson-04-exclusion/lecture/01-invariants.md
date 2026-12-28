# Что значит конфликт

## Definitions

Пусть у одной линии есть два интервала. Для полуоткрытых конечных интервалов положительной длины пересечение означает `a.start < b.end AND b.start < a.end`. В представлении диапазоном `a && b` уже учитывает открытые концы и включенность. Смежность `-|-` допускает стык без общей точки. `UNIQUE(start)` пропустит вложенный интервал с более поздним началом.

## Core Examples

<!-- check:read -->
```sql
SELECT a,b,a && b AS clash,a -|- b AS adjacent
FROM (VALUES (int4range(1,3),int4range(3,5)),
             (int4range(1,3,'[]'),int4range(3,5)),
             ('empty'::int4range,int4range(1,NULL))) v(a,b)
ORDER BY a,b;
```

```text
empty │ [1,) │ f │ f
[1,3) │ [3,5) │ f │ t
[1,4) │ [3,5) │ t │ f
```

## Logical Model

`EXCLUDE USING gist (during WITH &&)` требует, чтобы для каждой пары строк сравнение не было истинным. Дополнительное сравнение `room WITH =` ограничивает конфликт одним помещением. `FALSE` или `NULL` хотя бы в одном компоненте снимает конфликт. Поэтому ресурсу и периоду обычно нужна обязательность, периоду — еще непустота.

## Syntax and Forms

В контрольной схеме одна неделимая линия, единица учета — календарный день. Оператор и класс GiST для `daterange` встроены. Ограничение создает поддерживающий индекс.

```sql
BEGIN;
CREATE TABLE sandbox.line_slot (
    id int PRIMARY KEY, during daterange NOT NULL,
    CHECK (NOT isempty(during)),
    CONSTRAINT no_collision EXCLUDE USING gist (during WITH &&)
);
INSERT INTO sandbox.line_slot VALUES
  (1,'[2024-05-01,2024-05-04)'), (2,'[2024-05-04,2024-05-05)');
-- Отдельно: (3,'[2024-05-02,2024-05-03)') даст 23P01.
SELECT id,lower(during),upper(during) FROM sandbox.line_slot ORDER BY id;
ROLLBACK;
```

## Counterexamples and Anti-Patterns

`NULL::daterange`, `daterange(NULL,NULL)` и `'empty'::daterange` — разные вещи. Второе — диапазон без границ, конфликтует с любой непустой бронью. Чтобы требовать конечные даты, кроме `lower_inf` и `upper_inf` учти явные значения дат `infinity` и `-infinity`, проверив `isfinite` у существующих границ.

<!-- check:read -->
```sql
SELECT r, isempty(r), lower_inf(r), upper_inf(r), isfinite(upper(r))
FROM (VALUES (daterange(NULL,NULL)), ('[2024-01-01,infinity)'::daterange),
             ('empty'::daterange), (NULL::daterange)) d(r)
ORDER BY r NULLS LAST;
```

```text
empty │ t │ f │ f │ ∅
(,) │ f │ t │ t │ ∅
[2024-01-01,infinity) │ f │ f │ f │ f
∅ │ ∅ │ ∅ │ ∅ │ ∅
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-04) · [Документация](91-further-reading.md#sources)
