# Дальнейшее чтение

## Long Read

Разбери, что обеспечивает ключ лидера и что добавляет независимый контроль отключения. Сравни эту гарантию с обнаружением режима сервера в libpq и с таблицей возможностей PgBouncer.

## Sources

- [PostgreSQL 18 · Идентификатор системы и линия контрольной точки](https://www.postgresql.org/docs/18/functions-info.html#FUNCTIONS-INFO-CONTROLDATA)
- [PostgreSQL 18 · Остановка и повышение сервера через `pg_ctl`](https://www.postgresql.org/docs/18/app-pg-ctl.html)
- [PostgreSQL 18 · `warm-standby`](https://www.postgresql.org/docs/18/warm-standby.html)
- [PostgreSQL 18 · Failover](https://www.postgresql.org/docs/18/warm-standby-failover.html)
- [PostgreSQL 18 · `functions-admin`](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · `app-pgrewind`](https://www.postgresql.org/docs/18/app-pgrewind.html)
- [PostgreSQL 18 · `libpq-connect`](https://www.postgresql.org/docs/18/libpq-connect.html)
- [Patroni · Watchdog support](https://raw.githubusercontent.com/patroni/patroni/master/docs/watchdog.rst)
- [PgBouncer · Возможности режимов пула](https://www.pgbouncer.org/features.html)
- [PgBouncer · Настройка](https://www.pgbouncer.org/config.html)

## Self-Study Prompts

При какой модели отказа безопаснее дольше отказывать в записи? Опиши минимальные сведения для восстановления прав клиента без двойного выполнения.

[К оглавлению](README.md)
