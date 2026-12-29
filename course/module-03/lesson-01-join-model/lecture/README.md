# 03.01. Перекрёстное и внутреннее соединения

[К модулю](../../README.md) · [Конспект](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-03.md#урок-01)

1. [Введение](00-orientation.md)
2. [Декартово произведение: CROSS JOIN](01-cross.md)
3. [Внутреннее соединение: условия ON и WHERE](02-inner.md)
   - [Сравнение ключей с NULL](02-inner.md#сравнение-ключей-с-null)
   - [Преобразование ключей перед сравнением](02-inner.md#преобразование-ключей-перед-сравнением)
4. [Самопроверка](90-self-check.md)
5. [Дальнейшее чтение](91-further-reading.md) · [Источники](91-further-reading.md#источники)

Примеры рассчитаны на PostgreSQL 18. Выполняй их под `sql_student` с `search_path = pg_catalog, academy` и `TimeZone = UTC`. В результатах `│` разделяет столбцы, `∅` обозначает SQL-`NULL`, а `t` и `f` означают `TRUE` и `FALSE`.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
