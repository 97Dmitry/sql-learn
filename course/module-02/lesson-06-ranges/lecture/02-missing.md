# Пустота, неизвестность и бесконечность

## Definitions

`lower`, `upper` возвращают конечные значения границ, если они заданы; `lower_inc`, `upper_inc` проверяют включение, `lower_inf`, `upper_inf` — отсутствие соответствующего ограничения. Для `empty` обе границы дают SQL-`NULL`, флаги включения и неограниченности ложны.

## Core Examples

<!-- check:read -->
```sql
SELECT r, isempty(r) AS empty, upper(r) AS hi, upper_inf(r) AS unbounded,
       upper_inc(r) AS included
FROM (VALUES (1,NULL::daterange),(2,'empty'::daterange),
             (3,daterange(DATE '2024-01-01',NULL)),
             (4,daterange(DATE '2024-01-01','infinity'))) AS v(n,r) ORDER BY n;
```

```text
∅ │ ∅ │ ∅ │ ∅ │ ∅
empty │ t │ ∅ │ f │ f
[2024-01-01,) │ f │ ∅ │ t │ f
[2024-01-01,infinity) │ f │ infinity │ f │ f
```

## Advanced Notes

Бесконечное значение подтипа `date 'infinity'` отличается от отсутствующего предела. Диапазон с исключенным явным `infinity` не содержит саму эту дату, а диапазон без верхней границы ее содержит. Пропущенная граница всегда исключающая, даже если запрошена квадратная скобка.

<!-- check:read -->
```sql
SELECT discount_id, tstzrange(starts_at, ends_at) AS validity,
       tstzrange(starts_at, ends_at) @> TIMESTAMPTZ '2024-01-31 18:00+00' AS at_change
FROM discounts WHERE discount_id IN (1,2) ORDER BY discount_id;
```

```text
1 │ ["2023-12-31 18:00:00+00","2024-01-31 18:00:00+00") │ f
2 │ ["2024-01-31 18:00:00+00",) │ t
```

## Hidden Pitfalls

Если неизвестность срока означает «нельзя судить», конструктор без предыдущей проверки даст слишком сильный ответ. Для пустого периода `upper(r) IS NULL` тоже истинно: этот тест не выделяет только бессрочные периоды.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-06) · [Документация](91-further-reading.md#sources)
