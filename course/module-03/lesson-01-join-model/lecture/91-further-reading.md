# Дальнейшее чтение

## Имена таблиц и столбцов

В разделе о табличных выражениях сравни псевдоним таблицы и псевдоним результата соединения. Найди примеры, где после псевдонима указан список столбцов. Проверь на таблице `VALUES` из двух столбцов, как изменятся доступные имена, если в списке переименовать только первый.

## Когда уникальный столбец допускает несколько совпадений

Прочитай об ограничении `UNIQUE` и поведении `NULL` по умолчанию. Пусть справа есть значения 4, `NULL`, `NULL`, а слева 4 и `NULL`. Предскажи число пар при `=` и `IS NOT DISTINCT FROM`. Проверь прогноз на двух списках `VALUES` без создания таблиц. Какое свойство правого столбца позволило бы гарантировать не более одного совпадения при обоих сравнениях?

## Источники

- [PostgreSQL 18 · Табличные выражения, соединения и псевдонимы](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL 18 · Соединение таблиц на примере данных о погоде](https://www.postgresql.org/docs/18/tutorial-join.html)
- [PostgreSQL 18 · Синтаксис и порядок обработки SELECT](https://www.postgresql.org/docs/18/sql-select.html)
- [PostgreSQL 18 · Сравнения и проверка на NULL](https://www.postgresql.org/docs/18/functions-comparison.html)
- [PostgreSQL 18 · Ограничения уникальности](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [Postgres Pro · Табличные выражения и соединения](https://postgrespro.ru/docs/postgresql/18/queries-table-expressions)

[К оглавлению](README.md)
