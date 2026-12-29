# Дальнейшее чтение

## Long Read

Сравни модель снимка `pg_dump` с физической копией и воспроизведением WAL. Отдельно проследи судьбу табличных пространств, прав, расширений и зависимостей манифестов.

## Sources

- [PostgreSQL 18 · Пауза и возобновление восстановления](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-RECOVERY-CONTROL)
- [PostgreSQL 18 · Роли кластера](https://www.postgresql.org/docs/18/catalog-pg-authid.html), [права на таблицу в `relacl`](https://www.postgresql.org/docs/18/catalog-pg-class.html) и [проверка от имени роли](https://www.postgresql.org/docs/18/sql-set-role.html)
- [PostgreSQL 18 · Проверка границы в `recoveryStopsBefore`](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/access/transam/xlogrecovery.c) — точная семантика сравнения времени в этой ветке.
- [PostgreSQL 18 · `backup-dump`](https://www.postgresql.org/docs/18/backup-dump.html)
- [PostgreSQL 18 · `backup-file`](https://www.postgresql.org/docs/18/backup-file.html)
- [PostgreSQL 18 · Making a Base Backup](https://www.postgresql.org/docs/18/continuous-archiving.html#BACKUP-BASE-BACKUP)
- [PostgreSQL 18 · `app-pgdump`](https://www.postgresql.org/docs/18/app-pgdump.html)
- [PostgreSQL 18 · Связь столбца с последовательностью](https://www.postgresql.org/docs/18/functions-info.html)
- [PostgreSQL 18 · `is_called` и поведение при откате](https://www.postgresql.org/docs/18/functions-sequence.html)
- [PostgreSQL 18 · Шаг, кэш и цикл](https://www.postgresql.org/docs/18/sql-createsequence.html)
- [PostgreSQL 18 · Видимость `last_value`](https://www.postgresql.org/docs/18/view-pg-sequences.html)
- [PostgreSQL 18 · `app-pg-dumpall`](https://www.postgresql.org/docs/18/app-pg-dumpall.html)
- [PostgreSQL 18 · `app-pgrestore`](https://www.postgresql.org/docs/18/app-pgrestore.html)
- [PostgreSQL 18 · `app-pgbasebackup`](https://www.postgresql.org/docs/18/app-pgbasebackup.html)
- [PostgreSQL 18 · `app-pgverifybackup`](https://www.postgresql.org/docs/18/app-pgverifybackup.html)
- [PostgreSQL 18 · `app-pgcombinebackup`](https://www.postgresql.org/docs/18/app-pgcombinebackup.html)
- [PostgreSQL 18 · `continuous-archiving`](https://www.postgresql.org/docs/18/continuous-archiving.html)
- [PostgreSQL 18 · `runtime-config-wal`](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 · `recovery_target_xid`](https://www.postgresql.org/docs/18/runtime-config-wal.html#GUC-RECOVERY-TARGET-XID)

## Self-Study Prompts

Может ли полностью доступный архив повредить новому ведущему после восстановления старой истории? Объясни, как предотвратить смешение архивов и как проверять правила хранения.

[К оглавлению](README.md)
