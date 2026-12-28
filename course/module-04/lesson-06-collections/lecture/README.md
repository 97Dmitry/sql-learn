# 04.06. Агрегаты с порядком элементов

[К модулю](../../README.md) · [Выжимка](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-04.md#урок-06)

Для API нужна карточка заказа со списком событий в хронологическом порядке. Отсутствие списка, пустой список и элемент с пропущенными данными различаются на стороне клиента.

1. [Цель и границы](00-orientation.md)
2. [Порядок аргументов и разделители](01-ordered-input.md)
3. [Формат документа и пустой список](02-empty-list.md)
4. [Покрытие по группам и разрывы](03-coverage.md#logical-model)
5. [Самопроверка](90-self-check.md#expected-questions) · [перенос в практику](90-self-check.md#practice-transfer)
6. [Чтение и источники](91-further-reading.md#long-read)

Проверяемые выборки даны для PostgreSQL 18, `sql_student`, `search_path = pg_catalog, academy`, `TimeZone = UTC`. Под ними — вывод в порядке столбцов: `│` разделяет поля, `∅` означает SQL-`NULL`, `t` / `f` — логические значения.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
