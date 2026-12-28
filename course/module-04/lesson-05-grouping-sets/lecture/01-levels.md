# Наборы ключей и пустая группировка

## Definitions

Набор группировки — список выражений для одной независимой свертки одного и того же входа. `GROUPING SETS` перечисляет их явно. Ключ, которого нет в конкретном наборе, в проекции получает `NULL`. Смысл такого пропуска известен только вместе с уровнем.

## Syntax and Forms

`GROUP BY GROUPING SETS ((a,b),(a),())`. `ROLLUP` убирает элементы справа налево, поэтому год, месяц, день размещают от общего к частному. `CUBE` порождает все подмножества элементов, включая пустое. В `ROLLUP((country,city),method)` пара в скобках — один элемент.

## Logical Model

Сначала отфильтруй факты и вообрази отдельную группировку по каждому набору. Дополни поля, которых нет в данном уровне, собери все строки с повторами. `HAVING` действует на каждую группу, включая общий итог. Фильтрация слабых групп детализации сама по себе не меняет состав общего итога.

## Core Examples

<!-- check:read -->
```sql
SELECT region, channel, count(*) AS orders, sum(amount) AS total
FROM (VALUES ('E','web',20),('E','shop',15),('W','web',10)) AS t(region,channel,amount)
GROUP BY ROLLUP(region,channel)
ORDER BY region NULLS LAST, channel NULLS LAST;
```

```text
E │ shop │ 1 │ 15
E │ web │ 1 │ 20
E │ ∅ │ 2 │ 35
W │ web │ 1 │ 10
W │ ∅ │ 1 │ 10
∅ │ ∅ │ 3 │ 45
```

<!-- check:read -->
```sql
SELECT k, count(*) AS rows_seen, sum(amount) AS total, grouping(k) AS omitted
FROM (VALUES (1,10)) AS t(k,amount) WHERE false
GROUP BY GROUPING SETS ((k),());
```

```text
∅ │ 0 │ ∅ │ 1
```

## Counterexamples and Anti-Patterns

`GROUP BY month, ROLLUP(method,status)` имеет неявный общий для всех наборов ключ месяца. Годового или полного итога не будет. `CUBE` от трех элементов — восемь наборов, а не восемь выходных строк. Число групп определяется количеством встреченных комбинаций в каждом наборе.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-05) · [Документация](91-further-reading.md#sources)
