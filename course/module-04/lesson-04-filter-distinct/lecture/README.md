# 04.04. Независимые показатели и уникальность внутри группы

[К модулю](../../README.md) · [Выжимка](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-04.md#урок-04)

На один заказ приходятся несколько попыток оплаты. Число заказов, число успешных попыток и сумма списаний требуют трех разных правил счета.

1. [Цель и границы](00-orientation.md)
2. [Объект подсчета и повторы](01-within-distinct.md)
3. [Условный вход и нулевой вклад](02-conditional.md)
4. [Самопроверка](90-self-check.md#expected-questions) · [перенос в практику](90-self-check.md#practice-transfer)
5. [Чтение и источники](91-further-reading.md#long-read)

Проверяемые выборки даны для PostgreSQL 18, `sql_student`, `search_path = pg_catalog, academy`, `TimeZone = UTC`. Под ними — вывод в порядке столбцов: `│` разделяет поля, `∅` означает SQL-`NULL`, `t` / `f` — логические значения.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
