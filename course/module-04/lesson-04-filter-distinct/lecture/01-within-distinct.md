# Объект подсчета и повторы

## Definitions

`DISTINCT` у агрегата действует на набор его аргументов в пределах одной группы. Внешний `SELECT DISTINCT` сравнивает уже выведенные строки. Идентичные суммы двух разных операций остаются двумя денежными фактами.

## Syntax and Forms

`агрегат([ALL | DISTINCT] выражение [, ...])`. По умолчанию учитываются повторы. У `count` один обычный аргумент, поэтому для пары нужны скобки конструктора строки: `count(DISTINCT (user_id,product_id))`. Запись `count(DISTINCT a,b)` ищет агрегат от двух аргументов.

## Logical Model

Фиксируем группу и отобранные для агрегата строки. По аргументам устраняем дубли, затем применяем правило учета пропусков самой функции. Например, в паре `(1,NULL)` есть пропуск, но это существующее составное значение. Две такие пары совпадают для дедупликации.

## Core Examples

<!-- check:read -->
```sql
SELECT count(*) AS facts, count(DISTINCT a) AS ids,
       count(DISTINCT (a,b)) AS pairs,
       sum(b) AS correct_total, sum(DISTINCT b) AS different_amounts
FROM (VALUES (1,30),(2,30),(2,NULL),(2,NULL),(NULL,NULL)) AS s(a,b);
```

```text
5 │ 2 │ 4 │ 60 │ 30
```

<!-- check:read -->
```sql
SELECT order_id, currency_code, count(*) AS attempts, count(DISTINCT amount) AS amounts,
       sum(amount) AS attempted, sum(DISTINCT amount) AS unique_amounts
FROM payments JOIN orders USING (order_id)
GROUP BY order_id, currency_code HAVING count(*) > 1 ORDER BY order_id;
```

```text
11 │ USD │ 2 │ 1 │ 310.80 │ 155.40
15 │ USD │ 2 │ 2 │ 1569.00 │ 1569.00
19 │ USD │ 2 │ 1 │ 320.00 │ 160.00
23 │ EUR │ 2 │ 1 │ 1650.00 │ 825.00
24 │ USD │ 2 │ 1 │ 25.50 │ 12.75
25 │ USD │ 2 │ 1 │ 51.00 │ 25.50
29 │ EUR │ 2 │ 1 │ 1600.00 │ 800.00
```

## Counterexamples and Anti-Patterns

Числа в последней паре столбцов могут случайно совпасть. Ни одно из них само по себе не означает полученные деньги. У заказа `11` неуспешная попытка и успешный повтор на ту же сумму дают одно списание. У заказа `24` обе попытки успешны, поэтому `sum(DISTINCT amount)` теряет половину денег. Для различения этих случаев нужен статус операции.

## Advanced Notes

Дедупликация может требовать дополнительной сортировки и временного места, влияет на возможность частичной агрегации. На нескольких независимых связях рост промежуточного результата сохраняется даже там, где `count(DISTINCT id)` дает верную меру. Сначала проверь необходимость такого соединения.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-04) · [Документация](91-further-reading.md#sources)
