# Дополнительное чтение и документация

## Срок действия ключа лидера и отключение узла

Сопоставь срок действия ключа лидера в Patroni и момент, когда `watchdog` должен исключить дальнейшие подтверждения. Затем проверь, какие сведения о сервере доступны libpq и какие свойства сеанса сохраняет каждый режим PgBouncer.

## Источники

- [PostgreSQL 18 · Идентификатор системы и линия контрольной точки](https://www.postgresql.org/docs/18/functions-info.html#FUNCTIONS-INFO-CONTROLDATA)
- [PostgreSQL 18 · Остановка и повышение сервера через `pg_ctl`](https://www.postgresql.org/docs/18/app-pg-ctl.html)
- [PostgreSQL 18 · Передача WAL резервным серверам](https://www.postgresql.org/docs/18/warm-standby.html)
- [PostgreSQL 18 · Действия при отказе ведущего](https://www.postgresql.org/docs/18/warm-standby-failover.html)
- [PostgreSQL 18 · Функции управления восстановлением и повышением](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · Возврат разошедшегося узла через pg_rewind](https://www.postgresql.org/docs/18/app-pgrewind.html)
- [PostgreSQL 18 · Выбор сервера в libpq](https://www.postgresql.org/docs/18/libpq-connect.html)
- [Patroni · Защита от потери управления ведущим через watchdog](https://raw.githubusercontent.com/patroni/patroni/master/docs/watchdog.rst)
- [PgBouncer · Возможности режимов пула](https://www.pgbouncer.org/features.html)
- [PgBouncer · Настройка](https://www.pgbouncer.org/config.html)

## Повтор операции после переключения

Предположи, что два клиента отправили одинаковый запрос по одному ключу: один через старое соединение, другой через новое. Оба потеряли связь до ответа. Как установить, сколько операций было выполнено, если часть сведений хранится у внешнего провайдера? При каких условиях безопаснее отложить возобновление записи?

[К оглавлению](README.md)
