# Пустой вход и известные значения

## Definitions

Обычный агрегат вычисляет одно значение по совокупности строк группы. В запросе без `GROUP BY`, но с агрегатом на этом уровне существует одна общая группа даже при пустом входе. Итоговая строка может быть отфильтрована позже. Не путай агрегат `max(x)` и скалярное сравнение нескольких аргументов `greatest(x,y)`.

## Syntax and Forms

`count(*)`, `count(выражение)`, `sum(выражение)`, `avg(выражение)`, `min(выражение)`, `max(выражение)`. Звездочка здесь обозначает счет строк и не раскрывает список полей. `count(1)` считает все строки, потому что аргумент всегда известен. `count(false)` тоже.

## Logical Model

Сначала установи строки после `FROM` и `WHERE`. Затем вычисли аргумент на каждой и примени правила конкретного агрегата. Например, если товар без себестоимости, выражение `price - cost_price` дает пропуск и не участвует в средней марже. Отдельное усреднение двух исходных колонок изменит состав одного из знаменателей.

## Core Examples

<!-- check:read -->
```sql
SELECT count(*) AS items, count(cost_price) AS valued,
       count(*) - count(cost_price) AS missing,
       round(avg(price - cost_price), 2) AS paired,
       round(avg(price) - avg(cost_price), 2) AS different_bases
FROM products;
```

```text
18 │ 16 │ 2 │ 89.39 │ 64.42
```

<!-- check:read -->
```sql
SELECT count(*) AS rows_seen, count(n) AS known, sum(n), avg(n), min(n), max(n)
FROM (VALUES (NULL::int),(NULL)) AS v(n);
```

```text
2 │ 0 │ ∅ │ ∅ │ ∅ │ ∅
```

<!-- check:read -->
```sql
SELECT count(*) AS rows_seen, count(price) AS known, sum(price),
       sum(coalesce(price,0)) AS inside, coalesce(sum(price),0) AS outside
FROM products WHERE false;
```

```text
0 │ 0 │ ∅ │ ∅ │ 0
```

## Counterexamples and Anti-Patterns

На пустом входе вычислять внутренний `coalesce` вообще не на чем. Внешний может заменить результат. У `LEFT JOIN` вместо пустоты часто есть одна дополненная строка, поэтому счетчик по ключу факта надежнее `count(*)` для числа партнеров.

## Advanced Notes

`count(ROW(NULL,NULL))` считает существующее составное значение, у которого пусты атрибуты. Проверка составной строки оператором `IS NULL` имеет специальную семантику. Складывать эти две интуиции нельзя.

<!-- check:read -->
```sql
SELECT count(ROW(NULL::int,NULL::int)) AS rows_counted,
       ROW(NULL::int,NULL::int) IS NULL AS row_test, count(false) AS known_false;
```

```text
1 │ t │ 1
```

## Все проверки пройдены или все известные ответы положительны

`bool_and` и его стандартный синоним `every` требуют истинности всех **известных** входов. `bool_or` ищет хотя бы одно истинное значение. Если нет ни одного известного входа, у всех трех результат `NULL`. Это отличается от вычисления цепочки скалярных выражений `TRUE AND NULL` и от квантора `ALL` на пустом наборе.

<!-- check:read -->
```sql
SELECT g, count(*), count(ok), bool_and(ok), every(ok), bool_or(ok), bool_and(ok IS TRUE)
FROM (VALUES (1,true), (1,NULL), (2,false), (2,NULL), (3,NULL)) AS t(g,ok)
GROUP BY g ORDER BY g;
```

```text
1 │ 2 │ 1 │ t │ t │ t │ f
2 │ 2 │ 1 │ f │ f │ f │ f
3 │ 1 │ 0 │ ∅ │ ∅ │ ∅ │ f
```

Здесь `GROUP BY g` запускает независимый расчет для каждого номера; подробно он разобран в [следующем уроке](../../lesson-02-group-by/lecture/README.md). В первой группе из двух проверок завершена одна. Для допуска, где **каждая имеющаяся** проверка обязана иметь положительный ответ, подходит последний столбец. Он все еще не обнаружит обязательную проверку, которой нет среди строк вообще. Для этого сравни состав полученных проверок со списком обязательных.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-01) · [Документация](91-further-reading.md#sources)
