# Кванторы и три возможных ответа

## Definitions

`ANY` (синоним `SOME`) требует хотя бы одного истинного сравнения, `ALL` требует всех истинных. Сравнение дает `true`, `false` или `unknown`. Дубли сами по себе не меняют итог логического объединения одного и того же результата.

## Syntax and Forms

`x оператор ANY (SELECT y ...)`, `x оператор ALL (SELECT y ...)`, `x [NOT] IN (SELECT y ...)`. В скалярной форме нужен один столбец. Оператор должен давать логическое значение. `x = ANY (ARRAY[...])` — родственная форма с выражением массива вместо запроса.

## Logical Model

Для `ANY` достаточно одного `true`, иначе при неизвестном сравнении получаем `NULL`, иначе `false`. Для `ALL` достаточно одного `false`, иначе при неизвестном сравнении получаем `NULL`, иначе `true`. Это модель свертки через `OR` и `AND`, без гарантии порядка фактической проверки.

## Core Examples

<!-- check:read -->
```sql
SELECT x, x IN (SELECT v FROM (VALUES (1),(NULL)) AS r(v)) AS member,
       x NOT IN (SELECT v FROM (VALUES (1),(NULL)) AS r(v)) AS outsider,
       x <> ANY (SELECT v FROM (VALUES (1),(2)) AS r(v)) AS differs_from_some,
       x <> ALL (SELECT 1 WHERE false) AS none_match_empty
FROM (VALUES (1),(2),(NULL)) AS l(x) ORDER BY x NULLS LAST;
```

```text
1 │ t │ f │ t │ t
2 │ ∅ │ ∅ │ t │ t
∅ │ ∅ │ ∅ │ ∅ │ t
```

При `x=1` совпадение определяет результат несмотря на `NULL` справа. При `x=2` совпадений нет, но одно сравнение неизвестно. В фильтре исчезнут обе строки по разным причинам. `<> ANY` требует отличия хотя бы от одного, поэтому может быть истинным даже для члена списка.

<!-- check:read -->
```sql
SELECT NULL::int = ANY (SELECT 1 WHERE false) AS empty_some,
       NULL::int = ANY (NULL::int[]) AS null_array,
       4 > ALL (SELECT 1 WHERE false) AS above_all,
       4 > (SELECT max(x) FROM (VALUES (1)) AS s(x) WHERE false) AS above_max;
```

```text
f │ ∅ │ t │ ∅
```

## Counterexamples and Anti-Patterns

Сравнение `> ALL` не сводится без оговорок к `> max`. На пустом входе первое истинно. При `1,NULL` и числе 4 максимум пропускает неизвестное значение, тогда как `ALL` вернет неизвестность.

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-02) · [Документация](91-further-reading.md#sources)
