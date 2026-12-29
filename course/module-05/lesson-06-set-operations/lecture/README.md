# 05.06. Объединение, пересечение и разность результатов запросов

[К модулю](../../README.md) · [Выжимка](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-05.md#урок-06)

1. [Какие строки считать одинаковыми](00-orientation.md)
2. [Число повторений строки в UNION, INTERSECT и EXCEPT](01-counts.md)
3. [Порядок операций, типы столбцов и сортировка](02-precedence.md)
   - [Приоритет пересечения](02-precedence.md#приоритет-пересечения)
   - [Как PostgreSQL выбирает общий тип](02-precedence.md#как-postgresql-выбирает-общий-тип)
4. [Самопроверка](90-self-check.md)
5. [Дополнительное чтение и источники](91-further-reading.md)

Условия выполнения примеров: PostgreSQL 18, роль `sql_student`, `search_path = pg_catalog, academy`, `TimeZone = UTC`. В результатах `│` разделяет поля, `∅` означает SQL-`NULL`, `t` / `f` — логические значения.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
