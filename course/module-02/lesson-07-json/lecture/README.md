# 02.07. Документ JSONB и реляционные значения

[К модулю](../../README.md) · [Выжимка](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-02.md#урок-07)

Поставщики передают артикул и свободный набор свойств. Отсутствующий ключ, явный `null`, строка `"null"` и число в кавычках требуют разных действий при импорте.

1. [Цель и границы](00-orientation.md)
2. [Представление и извлечение](01-representation.md)
3. [Включение, ключи и сборка объекта](02-containment.md)
4. [Пути, последовательности и число строк](03-path.md)
5. [Самопроверка](90-self-check.md#expected-questions) · [перенос в практику](90-self-check.md#practice-transfer)
6. [Чтение и источники](91-further-reading.md#long-read)

Проверяемые выборки даны для PostgreSQL 18, `sql_student`, `search_path = pg_catalog, academy`, `TimeZone = UTC`. Под ними — вывод в порядке столбцов: `│` разделяет поля, `∅` означает SQL-`NULL`, `t` / `f` — логические значения.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
