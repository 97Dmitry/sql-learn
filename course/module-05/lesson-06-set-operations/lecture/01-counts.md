# Арифметика кратностей

## Definitions

В SQL результат без обещания уникальности — мультимножество. Операции сравнивают соответствующие поля полной выходной строки. Два `NULL` в одной позиции совместимы как повторы, если остальные поля тоже эквивалентны. Порядка по умолчанию нет.

## Syntax and Forms

`запрос { UNION | INTERSECT | EXCEPT } [ALL | DISTINCT] запрос`. По умолчанию каждое из этих действий возвращает только различные строки. Вариант без `ALL` для разности оставляет по одному экземпляру только там, где m положительно, а n равно нулю.

## Logical Model

Сначала представь обе стороны в согласованных типах. Для строки с m=3, n=1 обычное пересечение дает одну копию и обычная разность ноль. Разность с `ALL` даст две. Поздний `DISTINCT` от такой разности не эквивалентен обычному `EXCEPT`: одна лишняя копия все равно останется.

## Core Examples

<!-- check:read -->
```sql
SELECT k FROM (VALUES (1),(1),(1),(NULL),(NULL),(2)) AS l(k)
EXCEPT ALL
SELECT v FROM (VALUES (1),(NULL),(3)) AS r(v) ORDER BY k NULLS LAST;
```

```text
1
1
2
∅
```

<!-- check:read -->
```sql
SELECT k FROM (VALUES (1),(1),(1),(NULL),(NULL),(2)) AS l(k)
INTERSECT
SELECT v FROM (VALUES (1),(NULL),(3)) AS r(v) ORDER BY k NULLS LAST;
```

```text
1
∅
```

## Counterexamples and Anti-Patterns

Добавка `source` в список полей до `UNION` отделит один канал от другого. Даже совпадающие покупатели уже не равны по полной строке. И наоборот, отбрасывание идентификатора события перед обычным объединением схлопнет разные покупки на одну сумму.

<!-- check:read -->
```sql
SELECT 'left' COLLATE "C" AS src, 7 AS client UNION SELECT 'right', 7 ORDER BY src;
```

```text
left │ 7
right │ 7
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-06) · [Документация](91-further-reading.md#sources)
