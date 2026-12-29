# Справка: семантика NULL

## Что означает NULL

`NULL` обозначает отсутствие значения. Результат обычного сравнения числа с `NULL` неизвестен. В таблицах истинности такой результат обозначают `UNKNOWN`; в SQL это `NULL` логического типа.

| Выражение | Результат |
| --- | --- |
| `NULL = NULL` | `UNKNOWN` |
| `NULL <> 5` | `UNKNOWN` |
| `NULL IS NULL` | `TRUE` |
| `NULL IS NOT DISTINCT FROM NULL` | `TRUE` |

`WHERE` оставляет только строки с результатом `TRUE`.

[Сравнения и проверка на NULL](../module-01/lesson-02-where-null/lecture/01-where-and-null.md)

## Трёхзначная логика

| `a` | `b` | `a AND b` | `a OR b` |
| --- | --- | --- | --- |
| `TRUE` | `TRUE` | `TRUE` | `TRUE` |
| `TRUE` | `FALSE` | `FALSE` | `TRUE` |
| `TRUE` | `UNKNOWN` | `UNKNOWN` | `TRUE` |
| `FALSE` | `TRUE` | `FALSE` | `TRUE` |
| `FALSE` | `FALSE` | `FALSE` | `FALSE` |
| `FALSE` | `UNKNOWN` | `FALSE` | `UNKNOWN` |
| `UNKNOWN` | `TRUE` | `UNKNOWN` | `TRUE` |
| `UNKNOWN` | `FALSE` | `FALSE` | `UNKNOWN` |
| `UNKNOWN` | `UNKNOWN` | `UNKNOWN` | `UNKNOWN` |

`NOT TRUE` даёт `FALSE`, `NOT FALSE` даёт `TRUE`, `NOT UNKNOWN` остаётся `UNKNOWN`.

[Составные условия](../module-01/lesson-02-where-null/lecture/02-compound.md)

## Отрицание не дополняет выборку

Строка, для которой условие `p` даёт `UNKNOWN`, не попадает ни в `WHERE p`, ни в `WHERE NOT p`. Чтобы получить все строки, не прошедшие проверку `WHERE p`, используй `WHERE p IS NOT TRUE`.

| Условие для числового столбца `x` | Какие строки пройдут отбор |
| --- | --- |
| `x <> 5` | Известные значения, кроме 5 |
| `NOT (x > 5)` | Известные значения, не превышающие 5 |
| `x IS DISTINCT FROM 5` | Все, кроме 5, включая `NULL` |
| `x <> 5 OR x IS NULL` | Те же строки, что и для `x IS DISTINCT FROM 5` |
| `x NOT IN (2, 5, NULL)` | Ни одной: для 2 и 5 условие ложно, в остальных случаях результат неизвестен |

[Отрицание условий](../module-01/lesson-02-where-null/lecture/02-compound.md) · [Сравнение с учётом NULL](../module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md)

## Вычисления с NULL

| Выражение | Результат |
| --- | --- |
| `'a' \|\| NULL \|\| 'b'` | `NULL` |
| `concat('a', NULL, 'b')` | `'ab'` |
| `concat_ws(':', 'a', NULL, 'b')` | `'a:b'` |
| `concat_ws(NULL, 'a', 'b')` | `NULL` |
| `price - cost_price` при `cost_price IS NULL` | `NULL` |
| `CASE` без `ELSE`, если ни одно условие не истинно | `NULL` |

В простой форме `CASE x WHEN NULL THEN …` сравнение на равенство с `NULL` не даст `TRUE`. Для пропущенного значения используй `CASE WHEN x IS NULL THEN …`.

[Строгие функции и объединение текста](../module-01/lesson-01-select-core/lecture/03-select-expressions.md#null-в-вычисляемых-выражениях)

## Повторы и сортировка

| Конструкция | Как учитывается `NULL` |
| --- | --- |
| `SELECT DISTINCT a, b` | Из двух строк `(NULL, 1)` останется одна. Строки `(NULL, 1)` и `(NULL, 2)` различаются. |
| `DISTINCT ON (k)` | Все строки с `k IS NULL` входят в одну группу. |
| `ORDER BY` | Положение `NULL` задаётся для каждого выражения [отдельно](ordering.md#null-в-сортировке). |

[Сравнение строк при удалении повторов](../module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md)

## Ограничение NOT NULL

`NOT NULL` запрещает хранить `NULL` в столбце таблицы. При [внешнем соединении](../module-03/README.md) в результате на месте этого столбца всё же может оказаться `NULL`, если соответствующая строка не найдена.

[Как проверить определение столбца](../module-01/lesson-01-select-core/lecture/03-select-expressions.md#null-в-вычисляемых-выражениях)
