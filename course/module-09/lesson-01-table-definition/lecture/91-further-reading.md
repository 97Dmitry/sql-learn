# Дальнейшее чтение

## Long Read

Сравни определение `serial` в Numeric Types с правилами владения, копирования таблиц через `LIKE INCLUDING IDENTITY` и `INCLUDING DEFAULTS`: может ли копия обращаться к прежней последовательности?

## Sources

- [PostgreSQL 18 · `sql-createtable`](https://www.postgresql.org/docs/18/sql-createtable.html)
- [PostgreSQL 18 · `ddl-default`](https://www.postgresql.org/docs/18/ddl-default.html)
- [PostgreSQL 18 · `ddl-identity-columns`](https://www.postgresql.org/docs/18/ddl-identity-columns.html)
- [PostgreSQL 18 · `ddl-generated-columns`](https://www.postgresql.org/docs/18/ddl-generated-columns.html)
- [PostgreSQL 18 · `datatype-numeric`](https://www.postgresql.org/docs/18/datatype-numeric.html)
- [PostgreSQL 18 · Длина и хранение символьных значений](https://www.postgresql.org/docs/18/datatype-character.html)
- [PostgreSQL 18 · Проверки строки и обязательность значения](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · `functions-sequence`](https://www.postgresql.org/docs/18/functions-sequence.html)
- [PostgreSQL 18 · `infoschema-columns`](https://www.postgresql.org/docs/18/infoschema-columns.html)

## Self-Study Prompts

Составь матрицу `INSERT`, `UPDATE` и `COPY` для обоих режимов identity. Укажи, где слово `OVERRIDING` вообще допустимо.

[К оглавлению](README.md)
