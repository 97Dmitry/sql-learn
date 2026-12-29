# Дальнейшее чтение

## Long Read

Проследи связь между `wal_writer_delay`, групповым сбросом и асинхронным подтверждением. Сравни ее с факторами долгой контрольной точки. Найди исключения, при которых требуется синхронная фиксация.

## Sources

- [PostgreSQL 18 · Позиции вставки, записи и сброса WAL](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-BACKUP)
- [PostgreSQL 18 · `wal-intro`](https://www.postgresql.org/docs/18/wal-intro.html)
- [PostgreSQL 18 · `wal-reliability`](https://www.postgresql.org/docs/18/wal-reliability.html)
- [PostgreSQL 18 · `wal-configuration`](https://www.postgresql.org/docs/18/wal-configuration.html)
- [PostgreSQL 18 · `wal-async-commit`](https://www.postgresql.org/docs/18/wal-async-commit.html)
- [PostgreSQL 18 · `runtime-config-wal`](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 · `runtime-config-replication`](https://www.postgresql.org/docs/18/runtime-config-replication.html)
- [PostgreSQL 18 · `datatype-pg-lsn`](https://www.postgresql.org/docs/18/datatype-pg-lsn.html)
- [PostgreSQL 18 · `monitoring-stats`](https://www.postgresql.org/docs/18/monitoring-stats.html)

## Self-Study Prompts

Какие данные придется собрать, чтобы отличить рост журнала из-за первой записи страниц от задержки освобождения старых сегментов? Может ли нагрузка приложения остаться той же?

[К оглавлению](README.md)
