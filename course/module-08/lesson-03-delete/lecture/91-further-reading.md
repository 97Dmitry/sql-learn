# Дальнейшее чтение

## Long Read

В `TRUNCATE` прочти Notes о секциях и `currval()`. В разделе MVCC Caveats сопоставь очистку целой таблицы с ее перезаписью через DDL. Построй временную диаграмму.

## Sources

- [PostgreSQL 18 · `sql-delete`](https://www.postgresql.org/docs/18/sql-delete.html)
- [PostgreSQL 18 · `sql-truncate`](https://www.postgresql.org/docs/18/sql-truncate.html)
- [PostgreSQL 18 · `ddl-constraints`](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · `mvcc-caveats`](https://www.postgresql.org/docs/18/mvcc-caveats.html)
- [PostgreSQL 18 · `explicit-locking`](https://www.postgresql.org/docs/18/explicit-locking.html)
- [PostgreSQL 18 · `routine-vacuuming`](https://www.postgresql.org/docs/18/routine-vacuuming.html)

## Self-Study Prompts

Как организовать удаление небольшими порциями, если PostgreSQL не дает прямой `DELETE … LIMIT`? Как обеспечить воспроизводимый выбор порции по ключу и проверить остаток?

[К оглавлению](README.md)
