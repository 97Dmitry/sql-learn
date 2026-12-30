# 03.06. JOIN USING, NATURAL JOIN и область видимости имён

[К модулю](../../README.md) · [Конспект](../summary.md) · [Карта тем](../topics.md) · [Карточка](../../../reference/module-03.md#урок-06)

1. [Введение](00-orientation.md)
2. [Общие столбцы в JOIN USING](01-using.md)
   - [Значение общего ключа в полном соединении](01-using.md#значение-общего-ключа-в-полном-соединении)
   - [Псевдоним списка USING](01-using.md#псевдоним-списка-using)
3. [Естественное соединение NATURAL JOIN](02-natural.md)
4. [Скобки и область видимости имён в FROM](03-scope.md)
5. [Самопроверка](90-self-check.md)
6. [Дальнейшее чтение](91-further-reading.md) · [Источники](91-further-reading.md#источники)

Примеры рассчитаны на PostgreSQL 18. Выполняй их под `sql_student` с `search_path = pg_catalog, academy` и `TimeZone = UTC`. В результатах `│` разделяет столбцы, `∅` обозначает SQL-`NULL`, а `t` и `f` означают `TRUE` и `FALSE`.

[Практика 01](../practices/practice-01.md) · [Условия перехода](../../../progression-policy.md)
