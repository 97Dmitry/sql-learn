# Дальнейшее чтение

## Long Read

Прочти раздел об `INSERT` и `MERGE` в `transaction-iso`. Сопоставь конфликт с невидимой в снимке строкой и новое сопоставление при конкурентном обновлении. Проверь ограничения вывода по `BY SOURCE`.

## Sources

- [PostgreSQL 18 · `sql-insert`](https://www.postgresql.org/docs/18/sql-insert.html)
- [PostgreSQL 18 · `sql-merge`](https://www.postgresql.org/docs/18/sql-merge.html)
- [PostgreSQL 18 · `functions-merge-support`](https://www.postgresql.org/docs/18/functions-merge-support.html)
- [PostgreSQL 18 · `transaction-iso`](https://www.postgresql.org/docs/18/transaction-iso.html)
- [PostgreSQL 18 · `ddl-constraints`](https://www.postgresql.org/docs/18/ddl-constraints.html)

## Self-Study Prompts

Как хранить идентификатор обработки и результат операции с приращениями, чтобы потеря ответа после фиксации не удваивала эффект при повторе?

[К оглавлению](README.md)
