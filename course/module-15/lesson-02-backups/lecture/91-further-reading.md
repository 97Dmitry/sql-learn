# Дополнительное чтение и документация

## Восстановление базы с расширением и табличным пространством

В одной из баз кластера установлено расширение, а часть таблиц размещена в отдельном табличном пространстве. Сравни логическую копию этой базы и физическую копию кластера. Проследи, откуда при восстановлении берутся роли, разрешения и файлы расширения. Для инкрементальной копии отдельно восстанови цепочку манифестов и требуемых диапазонов WAL.

## Источники

- [PostgreSQL 18 · Пауза и возобновление восстановления](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL)
- [PostgreSQL 18 · Роли кластера](https://www.postgresql.org/docs/18/catalog-pg-authid.html), [права на таблицу в `relacl`](https://www.postgresql.org/docs/18/catalog-pg-class.html) и [проверка от имени роли](https://www.postgresql.org/docs/18/sql-set-role.html)
- [PostgreSQL 18 · Проверка границы в `recoveryStopsBefore`](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/access/transam/xlogrecovery.c) — точная семантика сравнения времени в этой ветке.
- [PostgreSQL 18 · Выгрузка и восстановление логических копий](https://www.postgresql.org/docs/18/backup-dump.html)
- [PostgreSQL 18 · Копирование на уровне файловой системы](https://www.postgresql.org/docs/18/backup-file.html)
- [PostgreSQL 18 · Создание базовой копии](https://www.postgresql.org/docs/18/continuous-archiving.html#BACKUP-BASE-BACKUP)
- [PostgreSQL 18 · Форматы и параметры pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html)
- [PostgreSQL 18 · Связь столбца с последовательностью](https://www.postgresql.org/docs/18/functions-info.html)
- [PostgreSQL 18 · `is_called` и поведение при откате](https://www.postgresql.org/docs/18/functions-sequence.html)
- [PostgreSQL 18 · Шаг, кэш и цикл](https://www.postgresql.org/docs/18/sql-createsequence.html)
- [PostgreSQL 18 · Видимость `last_value`](https://www.postgresql.org/docs/18/view-pg-sequences.html)
- [PostgreSQL 18 · Выгрузка глобальных объектов через pg_dumpall](https://www.postgresql.org/docs/18/app-pg-dumpall.html)
- [PostgreSQL 18 · Выбор объектов и параллельная загрузка pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html)
- [PostgreSQL 18 · Получение физической копии через pg_basebackup](https://www.postgresql.org/docs/18/app-pgbasebackup.html)
- [PostgreSQL 18 · Этапы и ограничения проверки pg_verifybackup](https://www.postgresql.org/docs/18/app-pgverifybackup.html)
- [PostgreSQL 18 · Сборка инкрементальных копий через pg_combinebackup](https://www.postgresql.org/docs/18/app-pgcombinebackup.html)
- [PostgreSQL 18 · Архивирование WAL и линии времени](https://www.postgresql.org/docs/18/continuous-archiving.html)
- [PostgreSQL 18 · Параметры WAL и восстановления](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 · Выбор цели восстановления по XID](https://www.postgresql.org/docs/18/runtime-config-wal.html#GUC-RECOVERY-TARGET-XID)
- [Postgres Pro · Непрерывное архивирование и восстановление на момент времени](https://postgrespro.ru/docs/postgresql/18/continuous-archiving)

## Срок хранения архива после восстановления

Два узла независимо вышли из восстановления и начали архивировать WAL. При каких условиях их архивы могут смешаться? Как проверить, что правила удаления не уничтожат файлы, нужные оставшимся копиям?

[К оглавлению](README.md)
