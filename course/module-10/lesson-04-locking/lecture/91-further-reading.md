# Дальнейшее чтение

## Long Read

Прочти примечания SQL SELECT о блокировках при `OFFSET`, изменении порядка после ожидания и границе `WITH`. Сопоставь с режимом `ROW SHARE` на таблице.

## Sources

- [PostgreSQL 18 · `explicit-locking`](https://www.postgresql.org/docs/18/explicit-locking.html)
- [Ссылки и исключения](https://www.postgresql.org/docs/18/ddl-constraints.html), [ограничения диапазонов](https://www.postgresql.org/docs/18/rangetypes.html), [наблюдение ожиданий](https://www.postgresql.org/docs/18/functions-info.html)
- Реализация в ветви PostgreSQL 18: [проверка ссылок](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/utils/adt/ri_triggers.c) и [повторный поиск конфликтов](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/execIndexing.c)
- [PostgreSQL 18 · `sql-select`](https://www.postgresql.org/docs/18/sql-select.html)
- [PostgreSQL 18 · `sql-lock`](https://www.postgresql.org/docs/18/sql-lock.html)
- [PostgreSQL 18 · `sql-update`](https://www.postgresql.org/docs/18/sql-update.html)
- [PostgreSQL 18 · `errcodes-appendix`](https://www.postgresql.org/docs/18/errcodes-appendix.html)

## Self-Study Prompts

Переставь роли в опыте с полкой. Почему для удаления и для вставки ссылки возможен один SQLSTATE, хотя нарушителем оказался другой оператор?

Как измерить голодание задания? Придумай расписание, при котором очередь продвигается, а одно задание постоянно пропускается.

[К оглавлению](README.md)
