# Дополнительное чтение и документация

## Что произойдёт со слотом после смены ведущего

Проследи изменения `wal_status`, когда потребитель долго не подключается. Сравни удержание WAL физическим слотом и синхронизацию логических слотов для смены ведущего в PostgreSQL 18. Выясни, что происходит при достижении лимита хранения и при длительном простое.

## Источники

- [PostgreSQL 18 · Состояние восстановления и управление паузой](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL)
- [PostgreSQL 18 · Создание физической реплики с `pg_basebackup -R`](https://www.postgresql.org/docs/18/app-pgbasebackup.html)
- [PostgreSQL 18 · Передача WAL резервным серверам](https://www.postgresql.org/docs/18/warm-standby.html)
- [PostgreSQL 18 · Чтение на горячем резерве и конфликты](https://www.postgresql.org/docs/18/hot-standby.html)
- [PostgreSQL 18 · Настройки отправителя и резервного сервера](https://www.postgresql.org/docs/18/runtime-config-replication.html)
- [PostgreSQL 18 · Представления статистики и смысл счётчиков](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [PostgreSQL 18 · Позиции и состояния слотов репликации](https://www.postgresql.org/docs/18/view-pg-replication-slots.html)
- [PostgreSQL 18 · Как работает логическая репликация](https://www.postgresql.org/docs/18/logical-replication.html)
- [PostgreSQL 18 · Публикации и идентификация строк](https://www.postgresql.org/docs/18/logical-replication-publication.html)
- [PostgreSQL 18 · Ограничения логической репликации](https://www.postgresql.org/docs/18/logical-replication-restrictions.html)
- [PostgreSQL 18 · Конфликты при применении изменений](https://www.postgresql.org/docs/18/logical-replication-conflicts.html)
- [PostgreSQL 18 · Синхронизация логических слотов при переключении](https://www.postgresql.org/docs/18/logical-replication-failover.html)
- [PostgreSQL 18 · Фильтрация строк и преобразование UPDATE](https://www.postgresql.org/docs/18/logical-replication-row-filter.html)
- [Postgres Pro · Трансляция журналов на резервные серверы](https://postgrespro.ru/docs/postgresql/18/warm-standby)

## Почему расходятся отчёты при одинаковых данных

Подписчик применил все изменения таблицы, а отчёт на нём вычисляется локальной функцией и даёт другой результат. Как проверить определение функции, версии зависимостей, параметры сеанса и правила сортировки?

[К оглавлению](README.md)
