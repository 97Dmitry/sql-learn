# Дальнейшее чтение

## Long Read

Сопоставь секцию Migration в release notes PostgreSQL 18 с процедурой `pg_upgrade`. Уточни, какие сведения о распределениях нужно получать заново и какие зависимые действия выполняются отдельно в базах.

## Sources

- [PostgreSQL 18 · Восстановление архива и `--single-transaction`](https://www.postgresql.org/docs/18/app-pgrestore.html)
- [PostgreSQL 18 · Глобальные объекты кластера](https://www.postgresql.org/docs/18/app-pg-dumpall.html)
- [PostgreSQL 18 · `upgrading`](https://www.postgresql.org/docs/18/upgrading.html)
- [PostgreSQL 18 · `pgupgrade`](https://www.postgresql.org/docs/18/pgupgrade.html)
- [PostgreSQL 18 · Составные значения](https://www.postgresql.org/docs/18/rowtypes.html)
- [PostgreSQL 18 · Поля составного типа](https://www.postgresql.org/docs/18/catalog-pg-attribute.html) и [описание типа](https://www.postgresql.org/docs/18/catalog-pg-type.html)
- [PostgreSQL 18 · Метки и порядок перечисления](https://www.postgresql.org/docs/18/catalog-pg-enum.html)
- [PostgreSQL 18 · Описание результата в протоколе](https://www.postgresql.org/docs/18/protocol-message-formats.html) и [чтение полей в `libpq`](https://www.postgresql.org/docs/18/libpq-exec.html)
- [PostgreSQL 18 · `app-vacuumdb`](https://www.postgresql.org/docs/18/app-vacuumdb.html)
- [PostgreSQL 18 · `release-18`](https://www.postgresql.org/docs/18/release-18.html)
- [PostgreSQL 18 · `release`](https://www.postgresql.org/docs/18/release.html)
- [PostgreSQL 18 · `app-pgdump`](https://www.postgresql.org/docs/18/app-pgdump.html)
- [PostgreSQL 18 · `logical-replication-restrictions`](https://www.postgresql.org/docs/18/logical-replication-restrictions.html)
- [PostgreSQL 18 · `sql-altercollation`](https://www.postgresql.org/docs/18/sql-altercollation.html)
- [PostgreSQL 18 · `sql-alterdatabase`](https://www.postgresql.org/docs/18/sql-alterdatabase.html)
- [www.postgresql.org](https://www.postgresql.org/support/versioning/)

## Self-Study Prompts

Как оценить фактическое время отказа в записи при смене основной версии, если перед переключением подписчик догоняет поток медленнее, чем приходят новые изменения?

[К оглавлению](README.md)
