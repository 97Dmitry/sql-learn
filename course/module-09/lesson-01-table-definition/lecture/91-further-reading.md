# Дальнейшее чтение

## Последовательность при копировании таблицы

В разделе о числовых типах найди, как PostgreSQL разворачивает `serial`. Затем прочитай про `LIKE INCLUDING DEFAULTS` и `LIKE INCLUDING IDENTITY` в `CREATE TABLE`. Для исходной таблицы и копии нарисуй связи между столбцами и последовательностями. Различай два вопроса: какая таблица владеет последовательностью и какой столбец запрашивает у неё следующий номер.

## Перенос номеров из другой базы

Составь таблицу для `INSERT`, `UPDATE` и `COPY`: какие ручные значения допустимы в каждом режиме `IDENTITY`? В каких командах разрешено `OVERRIDING`? Рассмотри импорт номеров 1, 2 и 10 в новую таблицу. Что нужно выяснить, прежде чем разрешать обычные вставки?

## Источники

- [PostgreSQL 18 · CREATE TABLE: столбцы и ограничения](https://www.postgresql.org/docs/18/sql-createtable.html)
- [PostgreSQL 18 · Значения по умолчанию](https://www.postgresql.org/docs/18/ddl-default.html)
- [PostgreSQL 18 · Столбцы идентификации](https://www.postgresql.org/docs/18/ddl-identity-columns.html)
- [PostgreSQL 18 · Вычисляемые столбцы](https://www.postgresql.org/docs/18/ddl-generated-columns.html)
- [PostgreSQL 18 · Точность, масштаб и специальные числовые значения](https://www.postgresql.org/docs/18/datatype-numeric.html)
- [PostgreSQL 18 · Длина и хранение символьных значений](https://www.postgresql.org/docs/18/datatype-character.html)
- [PostgreSQL 18 · Проверки строки и обязательность значения](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · Функции последовательностей](https://www.postgresql.org/docs/18/functions-sequence.html)
- [PostgreSQL 18 · Сведения о столбцах в information_schema.columns](https://www.postgresql.org/docs/18/infoschema-columns.html)

[К оглавлению](README.md)
