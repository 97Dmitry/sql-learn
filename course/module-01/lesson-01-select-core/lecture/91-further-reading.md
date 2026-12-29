# Дополнительное чтение

## Когда вычисляются выражения

В [описании SELECT](https://www.postgresql.org/docs/18/sql-select.html#SQL-SELECT-LIST) прочти, как `ORDER BY` и `LIMIT` влияют на момент вычисления выражений. Сравни два случая: сложное выражение выводится только в результате или служит ещё и ключом сортировки. В каком случае PostgreSQL может вычислить его только для первых десяти строк?

В [правилах вычисления выражений](https://www.postgresql.org/docs/18/sql-expressions.html#SYNTAX-EXPRESS-EVAL) разобраны ограничения `CASE`. Выражение в простой форме `CASE` вычисляется один раз. Если при переходе к форме с условиями повторить в каждом `WHEN` вызов функции, возвращающей новое случайное число, сравнения могут относиться к разным числам. У агрегатных функций другая особенность: они могут быть вычислены раньше, чем окружающий их `CASE`. Мы вернёмся к этому в [модуле 04](../../../module-04/README.md).

## Сравнение с NULL в PostgreSQL

При обычных настройках `rating = NULL` даёт `NULL` даже для товара без рейтинга. В PostgreSQL есть параметр [`transform_null_equals`](https://www.postgresql.org/docs/18/functions-comparison.html), при включении которого сервер заменяет `rating = NULL` на `rating IS NULL`. Чтобы результат не зависел от настройки сервера, пиши `IS NULL` явно.

## Как меняется порядок обработки сложных запросов

В [справочнике по SELECT](../../../reference/query-shape.md#логический-порядок-обработки) можно проследить, на каком этапе работают другие конструкции. Например, после отбора строк в `WHERE` их можно [сгруппировать](../../../module-04/README.md) и отобрать группы. Результат этих действий доступен [оконным функциям](../../../module-07/README.md).

Обычный `DISTINCT` удаляет повторы среди выбранных значений. Для `DISTINCT ON` нужно также решить, [какая строка останется в каждой группе](../../lesson-07-distinct-and-duplicates/lecture/README.md). При [объединении результатов](../../../module-05/README.md) нескольких запросов общие `ORDER BY` и `LIMIT` действуют на результат объединения.

`OFFSET` пропускает строки перед отсчётом `LIMIT`, даже если в тексте написан после него. Так, `LIMIT 3 OFFSET 2` пропускает первые две строки и возвращает до трёх следующих. В [модуле о блокировках](../../../module-10/README.md) ты узнаешь, почему `FOR UPDATE` может заблокировать даже две пропущенные строки.

## Источники

Для первого знакомства с запросами подойдут [учебный раздел PostgreSQL 18 на русском языке](https://postgrespro.ru/docs/postgresql/18/tutorial-select) и глава 6 [учебного пособия Е. П. Моргунова](https://edu.postgrespro.ru/sql_primer.pdf).

В [конспекте CS 186 Калифорнийского университета в Беркли](https://cs186berkeley.net/fa22/resources/static/notes/n01-SQLPart1.pdf) на первых трёх страницах можно проследить, как из одной таблицы выбирают сначала столбцы, затем строки. В [курсе Гарвардского университета](https://cs50.harvard.edu/sql/notes/0/) те же операции показаны на каталоге книг. Там используется SQLite, поэтому синтаксис и правила типов сверяй с документацией PostgreSQL.

Документация PostgreSQL 18:

- [Выбор строк из таблицы](https://www.postgresql.org/docs/18/tutorial-select.html), [схемы и путь поиска](https://www.postgresql.org/docs/18/ddl-schemas.html), [источники строк и отбор](https://www.postgresql.org/docs/18/queries-table-expressions.html).
- [Список выражений и имена столбцов](https://www.postgresql.org/docs/18/queries-select-lists.html), [имена, литералы и комментарии](https://www.postgresql.org/docs/18/sql-syntax-lexical.html), [таблицы из значений VALUES](https://www.postgresql.org/docs/18/queries-values.html).
- [Синтаксис SELECT](https://www.postgresql.org/docs/18/sql-select.html), [сравнения](https://www.postgresql.org/docs/18/functions-comparison.html), [условные выражения](https://www.postgresql.org/docs/18/functions-conditional.html), [выбор общего типа для ветвей CASE](https://www.postgresql.org/docs/18/typeconv-union-case.html).
- [Функции и операторы](https://www.postgresql.org/docs/18/functions.html): [арифметика](https://www.postgresql.org/docs/18/functions-math.html), [операции со строками](https://www.postgresql.org/docs/18/functions-string.html), [даты и время](https://www.postgresql.org/docs/18/datatype-datetime.html).
- [Коды ошибок PostgreSQL](https://www.postgresql.org/docs/18/errcodes-appendix.html).

## Самостоятельные опыты

1. Выполни `SELECT 1, price, price * 2, char_length(sku) FROM academy.products;`. Как PostgreSQL назвал каждый столбец без `AS`? Как задать имена, которые сохранятся, если изменить вычисления?
2. Сравни `8 / 2` и `8.0 / 2`, затем замени 8 на 7 и на −7. Для каких исходных чисел разница между двумя видами деления не видна по числовому значению результата?
3. Прочти в документации, как PostgreSQL выбирает тип результатов `CASE`. Чем отличаются литерал `'2'` и выражение `'2'::text`, если в другой ветви записано целое число?

[Оглавление](README.md) · [Практика →](../practices/practice-01.md)
