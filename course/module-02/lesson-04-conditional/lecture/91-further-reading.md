# Дальнейшее чтение

## Long Read

Сравни `CASE`, `COALESCE` и `NULLIF` в разделе условных выражений. Затем в алгоритме разрешения общих типов найди специальное правило `ELSE` и проверь его на выражениях с явно заданными типами.

## Sources

- [PostgreSQL 18 · `functions-conditional`](https://www.postgresql.org/docs/18/functions-conditional.html)
- [PostgreSQL 18 · `functions-comparison`](https://www.postgresql.org/docs/18/functions-comparison.html)
- [PostgreSQL 18 · `typeconv-union-case`](https://www.postgresql.org/docs/18/typeconv-union-case.html)
- [PostgreSQL 18 · `sql-expressions`](https://www.postgresql.org/docs/18/sql-expressions.html)

## Self-Study Prompts

Когда `COALESCE(a,b)` совпадает с поисковой формой `CASE`, а когда повторное вычисление `a` в записи через `CASE` может изменить результат? Подумай о меняющейся функции.

[К оглавлению](README.md)
