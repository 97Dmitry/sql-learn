# Дальнейшее чтение

## Long Read

В `SELECT` прочитай Functional Dependencies и правила разрешения неоднозначности. Сопоставь `GROUP BY a+b` с `GROUP BY a,b`: можно ли из суммы восстановить каждый компонент?

## Sources

- [PostgreSQL 18 · `queries-table-expressions`](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL 18 · `sql-select`](https://www.postgresql.org/docs/18/sql-select.html)
- [PostgreSQL 18 · `functions-datetime`](https://www.postgresql.org/docs/18/functions-datetime.html)
- [PostgreSQL 18 · `ddl-constraints`](https://www.postgresql.org/docs/18/ddl-constraints.html)

## Self-Study Prompts

Построй контрпример, где группировка по текстовой подписи меняется при смене collation, а по идентификатору остается стабильной.

[К оглавлению](README.md)
