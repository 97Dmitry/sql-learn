# Дальнейшее чтение

## Long Read

Изучи заметки `UPDATE` о перемещении строки между секциями и конкурентной ошибке `40001`. Сопоставь с обновлением одной строки `READ COMMITTED`.

## Sources

- [PostgreSQL 18 · Операторы путей, `jsonb_set` и `jsonb_set_lax`](https://www.postgresql.org/docs/18/functions-json.html)

- [PostgreSQL 18 · `sql-update`](https://www.postgresql.org/docs/18/sql-update.html)
- [PostgreSQL 18 · `dml-update`](https://www.postgresql.org/docs/18/dml-update.html)
- [PostgreSQL 18 · `queries-table-expressions`](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL 18 · `functions-subquery`](https://www.postgresql.org/docs/18/functions-subquery.html)
- [PostgreSQL 18 · `transaction-iso`](https://www.postgresql.org/docs/18/transaction-iso.html)

## Self-Study Prompts

Как изменится договор, если отсутствующий параметр должен сохранять значение, а явный JSON `null` — удалять ключ? Сконструируй различающий вход для каждой политики.

Как заставить операцию либо обработать все переданные ключи, либо доказуемо отмениться при отсутствии хотя бы одного? Где проверяется требование к числу строк?

[К оглавлению](README.md)
