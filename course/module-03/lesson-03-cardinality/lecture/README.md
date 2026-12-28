# 03.03. Кардинальность и двойной счет

[К модулю](../../README.md) · [Выжимка](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-03.md#урок-03)

Сумма в реестре оплат внезапно удвоилась после добавления товаров. Нужно найти точную причину и спроектировать выход, для которого определено, что можно складывать.

1. [Цель и границы](00-orientation.md)
2. [Сколько пар дает один ключ](01-multiplicity.md)
3. [Как проверить смысл суммы](02-double-count.md)
4. [Самопроверка](90-self-check.md#expected-questions) · [перенос в практику](90-self-check.md#practice-transfer)
5. [Чтение и источники](91-further-reading.md#long-read)

Проверяемые выборки даны для PostgreSQL 18, `sql_student`, `search_path = pg_catalog, academy`, `TimeZone = UTC`. Под ними — вывод в порядке столбцов: `│` разделяет поля, `∅` означает SQL-`NULL`, `t` / `f` — логические значения.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
