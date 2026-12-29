# Дальнейшее чтение

## Long Read

Разбери `wal_status` и условия инвалидирования слота. Сравни защиту физического потока слотом с синхронизацией логических слотов для переключения ведущего в PostgreSQL 18.

## Sources

- [PostgreSQL 18 · Состояние восстановления и управление паузой](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL)
- [PostgreSQL 18 · Создание физической реплики с `pg_basebackup -R`](https://www.postgresql.org/docs/18/app-pgbasebackup.html)
- [PostgreSQL 18 · `warm-standby`](https://www.postgresql.org/docs/18/warm-standby.html)
- [PostgreSQL 18 · `hot-standby`](https://www.postgresql.org/docs/18/hot-standby.html)
- [PostgreSQL 18 · `runtime-config-replication`](https://www.postgresql.org/docs/18/runtime-config-replication.html)
- [PostgreSQL 18 · `monitoring-stats`](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [PostgreSQL 18 · `view-pg-replication-slots`](https://www.postgresql.org/docs/18/view-pg-replication-slots.html)
- [PostgreSQL 18 · `logical-replication`](https://www.postgresql.org/docs/18/logical-replication.html)
- [PostgreSQL 18 · `logical-replication-publication`](https://www.postgresql.org/docs/18/logical-replication-publication.html)
- [PostgreSQL 18 · `logical-replication-restrictions`](https://www.postgresql.org/docs/18/logical-replication-restrictions.html)
- [PostgreSQL 18 · `logical-replication-conflicts`](https://www.postgresql.org/docs/18/logical-replication-conflicts.html)
- [PostgreSQL 18 · `logical-replication-failover`](https://www.postgresql.org/docs/18/logical-replication-failover.html)

## Self-Study Prompts

Подписчик применил все изменения таблицы, но часть прикладного отчета вычисляется локальной функцией. Что проверить при различии версий, правил сортировки и конфигурации?

[К оглавлению](README.md)
