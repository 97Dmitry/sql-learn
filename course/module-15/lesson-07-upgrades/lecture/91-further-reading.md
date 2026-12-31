# Дальнейшее чтение

## Действия после смены основной версии

Прочитай раздел Migration в описании PostgreSQL 18 и сопоставь его с этапами `pg_upgrade`. Выясни, какую статистику придётся собрать заново и какие действия нужно повторить в каждой базе. Сравни рекомендации для обычного запуска и запуска без переноса статистики.

## Источники

- [pg_restore и восстановление в одной транзакции](https://www.postgresql.org/docs/18/app-pgrestore.html)
- [pg_dumpall и глобальные объекты](https://www.postgresql.org/docs/18/app-pg-dumpall.html)
- [Обновление кластера PostgreSQL](https://www.postgresql.org/docs/18/upgrading.html)
- [pg_upgrade: режимы, проверки и возврат](https://www.postgresql.org/docs/18/pgupgrade.html)
- [Составные типы и значения](https://www.postgresql.org/docs/18/rowtypes.html)
- [Описание столбцов в pg_attribute](https://www.postgresql.org/docs/18/catalog-pg-attribute.html) и [описание типа](https://www.postgresql.org/docs/18/catalog-pg-type.html)
- [Порядок меток в pg_enum](https://www.postgresql.org/docs/18/catalog-pg-enum.html)
- [Описание полей результата в протоколе](https://www.postgresql.org/docs/18/protocol-message-formats.html) и [чтение полей в `libpq`](https://www.postgresql.org/docs/18/libpq-exec.html)
- [vacuumdb и поэтапный анализ](https://www.postgresql.org/docs/18/app-vacuumdb.html)
- [Изменения в PostgreSQL 18](https://www.postgresql.org/docs/18/release-18.html)
- [Примечания ко всем выпускам](https://www.postgresql.org/docs/18/release.html)
- [Логическая выгрузка с pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html)
- [Ограничения логической репликации](https://www.postgresql.org/docs/18/logical-replication-restrictions.html)
- [Обновление версии правила сортировки](https://www.postgresql.org/docs/18/sql-altercollation.html)
- [Параметры базы и версия сортировки](https://www.postgresql.org/docs/18/sql-alterdatabase.html)
- [Нумерация и сроки поддержки версий](https://www.postgresql.org/support/versioning/)

## Расчёт перерыва в записи

Подписчик применяет изменения медленнее, чем они поступают. Оцени, насколько отстанет подписчик, если остановить запись сейчас или через десять минут. Сколько времени в каждом случае уйдёт на применение накопившихся изменений, а сколько на сверку и переключение клиентов? Какие скорости нужно измерить повторно после остановки записи?

[К оглавлению](README.md)
