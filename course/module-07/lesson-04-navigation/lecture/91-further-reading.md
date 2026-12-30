# Дальнейшее чтение

## Тип значения и тип замены

В таблице оконных функций сравни типы аргументов `lag` и `first_value`. Почему у `lag` для значения и замены указан `anycompatible`, а у смещения — `integer`? Проверь тип результата при целом значении и дробной замене как в первой, так и во второй строке.

## Одновременные изменения

Составь два журнала с одинаковым временем записей. В первом одна запись исправляет другую, во втором обе отражают самостоятельные изменения. В каком журнале обоснован интервал нулевой длительности? Что потеряется, если в обоих случаях оставить только последнюю запись каждого момента?

## Источники

- [PostgreSQL 18 · Конструкторы диапазонов и неограниченные границы](https://www.postgresql.org/docs/18/rangetypes.html)
- [PostgreSQL 18 · Обработка окон после группировки](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-WINDOW)
- [PostgreSQL 18 · Оконные функции, их аргументы и типы результатов](https://www.postgresql.org/docs/18/functions-window.html)
- [PostgreSQL 18 · Синтаксис оконных вызовов и границ рамки](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18 · Операции с датами, временем и интервалами](https://www.postgresql.org/docs/18/functions-datetime.html)
- [Postgres Pro · Аргументы оконных функций](https://postgrespro.ru/docs/postgresql/18/functions-window)

[К оглавлению](README.md)
