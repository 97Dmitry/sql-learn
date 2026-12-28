# Дальнейшее чтение

## Long Read

Разбери портал, доступный через `pg_cursors`, и поведение изменчивых выражений при обратном перемещении. Изучи последствия `WITH HOLD` для памяти и временного ввода-вывода.

## Sources

- [PostgreSQL 18 · `sql-declare`](https://www.postgresql.org/docs/18/sql-declare.html)
- [PostgreSQL 18 · `sql-fetch`](https://www.postgresql.org/docs/18/sql-fetch.html)
- [PostgreSQL 18 · `sql-move`](https://www.postgresql.org/docs/18/sql-move.html)
- [PostgreSQL 18 · `sql-close`](https://www.postgresql.org/docs/18/sql-close.html)
- [PostgreSQL 18 · `plpgsql-cursors`](https://www.postgresql.org/docs/18/plpgsql-cursors.html)
- [PostgreSQL 18 · `plpgsql-transactions`](https://www.postgresql.org/docs/18/plpgsql-transactions.html)
- [PostgreSQL 18 · `functions-info`](https://www.postgresql.org/docs/18/functions-info.html)

## Self-Study Prompts

Как возобновлять экспорт при обрыве, если данные изменяются и невозможно удерживать один снимок? Сформулируй, какие гарантии придется ослабить.

[К оглавлению](README.md)
