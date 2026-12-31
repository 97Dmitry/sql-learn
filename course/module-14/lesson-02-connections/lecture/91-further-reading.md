# Документация и самостоятельная работа

## Выбор между TLS и шифрованием GSSAPI

Сравни описание `hostssl` с параметрами `sslmode` и `gssencmode` в libpq. Рассмотри клиент, для которого доступно шифрование GSSAPI. Достаточно ли задать `verify-full`, чтобы он выбрал именно TLS? Какие условия проверяет каждая сторона?

## Проверка имени и адреса сервера

Рассмотри два профиля подключения без запуска клиента. В первом задано имя `db.example.org`, во втором указан IP-адрес того же узла. Сравни требования к сертификату по документации libpq. Затем оставь имя прежним и замени адрес клиента с IPv4 на IPv6. Какая сторона заметит эту замену при выборе правила доступа?

## Источники

- [PostgreSQL 18 · Формат и порядок правил pg_hba.conf](https://www.postgresql.org/docs/18/auth-pg-hba-conf.html)
- [PostgreSQL 18 · Парольная аутентификация](https://www.postgresql.org/docs/18/auth-password.html)
- [PostgreSQL 18 · Проверка локального пользователя методом peer](https://www.postgresql.org/docs/18/auth-peer.html)
- [PostgreSQL 18 · Защита TCP-соединений на сервере](https://www.postgresql.org/docs/18/ssl-tcp.html)
- [PostgreSQL 18 · `pg_stat_ssl` и видимость статистики](https://www.postgresql.org/docs/18/monitoring-stats.html#MONITORING-PG-STAT-SSL-VIEW)
- [PostgreSQL 18 · определения системных представлений](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/catalog/system_views.sql)
- [PostgreSQL 18 · TLS и проверка сертификата в libpq](https://www.postgresql.org/docs/18/libpq-ssl.html)
- [PostgreSQL 18 · Файл параметров клиентских сервисов](https://www.postgresql.org/docs/18/libpq-pgservice.html)
- [PostgreSQL 18 · Файл паролей клиента](https://www.postgresql.org/docs/18/libpq-pgpass.html)
- [PostgreSQL 18 · Параметры подключения libpq](https://www.postgresql.org/docs/18/libpq-connect.html)
- [PostgreSQL 18 · Подключения и резерв мест на сервере](https://www.postgresql.org/docs/18/runtime-config-connection.html)

[К оглавлению](README.md)
