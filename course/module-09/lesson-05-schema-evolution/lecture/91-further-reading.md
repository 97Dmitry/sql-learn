# Дальнейшее чтение

## Long Read

Сопоставь описание `ALTER TABLE` с таблицей конфликтующих блокировок и разделом MVCC Caveats. Отметь команды, которые могут обходиться без сканирования, но все равно стоят в очереди.

## Sources

- [PostgreSQL 18 · `sql-altertable`](https://www.postgresql.org/docs/18/sql-altertable.html)
- [PostgreSQL 18 · `ddl-alter`](https://www.postgresql.org/docs/18/ddl-alter.html)
- [PostgreSQL 18 · `explicit-locking`](https://www.postgresql.org/docs/18/explicit-locking.html)
- [PostgreSQL 18 · `catalog-pg-constraint`](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
- [PostgreSQL 18 · `catalog-pg-attribute`](https://www.postgresql.org/docs/18/catalog-pg-attribute.html)
- [PostgreSQL 18 · `release-18`](https://www.postgresql.org/docs/18/release-18.html)

## Self-Study Prompts

Спланируй переход с локального `timestamp` на `timestamptz` для города с повторяющимся осенним часом. Какие дополнительные сведения нужны до `USING`?

[К оглавлению](README.md)
