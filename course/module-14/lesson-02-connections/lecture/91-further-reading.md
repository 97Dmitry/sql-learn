# Дальнейшее чтение

## Long Read

Сравни `libpq-ssl` и `auth-pg-hba-conf` по двум независимым вопросам: что сервер требует от клиента и как клиент проверяет сервер. Отдельно прочти о взаимодействии GSS-шифрования и sslmode.

## Sources

- [PostgreSQL 18 · `auth-pg-hba-conf`](https://www.postgresql.org/docs/18/auth-pg-hba-conf.html)
- [PostgreSQL 18 · `auth-password`](https://www.postgresql.org/docs/18/auth-password.html)
- [PostgreSQL 18 · `auth-peer`](https://www.postgresql.org/docs/18/auth-peer.html)
- [PostgreSQL 18 · `ssl-tcp`](https://www.postgresql.org/docs/18/ssl-tcp.html)
- [PostgreSQL 18 · `pg_stat_ssl` и видимость статистики](https://www.postgresql.org/docs/18/monitoring-stats.html#MONITORING-PG-STAT-SSL-VIEW)
- [PostgreSQL 18 · определения системных представлений](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/catalog/system_views.sql)
- [PostgreSQL 18 · `libpq-ssl`](https://www.postgresql.org/docs/18/libpq-ssl.html)
- [PostgreSQL 18 · `libpq-pgservice`](https://www.postgresql.org/docs/18/libpq-pgservice.html)
- [PostgreSQL 18 · `libpq-pgpass`](https://www.postgresql.org/docs/18/libpq-pgpass.html)
- [PostgreSQL 18 · `libpq-connect`](https://www.postgresql.org/docs/18/libpq-connect.html)
- [PostgreSQL 18 · `runtime-config-connection`](https://www.postgresql.org/docs/18/runtime-config-connection.html)

## Self-Study Prompts

Как изменится исход проверки после перехода клиента с IPv4 на IPv6, если HBA и сертификаты не изменялись?

[К оглавлению](README.md)
