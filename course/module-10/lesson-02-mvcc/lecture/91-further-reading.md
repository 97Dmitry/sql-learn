# Дальнейшее чтение

## Long Read

Сопоставь документацию по системным колонкам с описанием `pg_snapshot` и `xid8`. Почему копирование всех чисел из вывода снимка не превращает SQL-запрос в универсальный тест видимости?

## Sources

- [PostgreSQL 18 · `mvcc-intro`](https://www.postgresql.org/docs/18/mvcc-intro.html)
- [PostgreSQL 18 · `transaction-iso`](https://www.postgresql.org/docs/18/transaction-iso.html)
- [PostgreSQL 18 · `ddl-system-columns`](https://www.postgresql.org/docs/18/ddl-system-columns.html)
- [PostgreSQL 18 · `functions-info`](https://www.postgresql.org/docs/18/functions-info.html)
- [PostgreSQL 18 · `transaction-id`](https://www.postgresql.org/docs/18/transaction-id.html)
- [PostgreSQL 18 · `xact-locking`](https://www.postgresql.org/docs/18/xact-locking.html)
- [PostgreSQL 18 · `view-pg-locks`](https://www.postgresql.org/docs/18/view-pg-locks.html)
- [PostgreSQL 18 · `storage-page-layout`](https://www.postgresql.org/docs/18/storage-page-layout.html)
- [PostgreSQL 18 · `routine-vacuuming`](https://www.postgresql.org/docs/18/routine-vacuuming.html)

## Self-Study Prompts

Сравни таблицу после тысяч правок одного ключа при коротких и долгих чтениях. Сформулируй проверяемый прогноз о числе версий и отдельно о размере файла.

[К оглавлению](README.md)
