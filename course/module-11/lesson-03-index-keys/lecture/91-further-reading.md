# Дальнейшее чтение

## Long Read

Сопоставь пример повторного поиска внутри диапазона из раздела Multicolumn Indexes с обычным условием `a=5 AND b>=42 AND c<77`. Когда выгодно перескочить к следующему `b`?

## Sources

- [PostgreSQL 18 · `indexes-multicolumn`](https://www.postgresql.org/docs/18/indexes-multicolumn.html)
- [PostgreSQL 18 · `indexes-ordering`](https://www.postgresql.org/docs/18/indexes-ordering.html)
- [PostgreSQL 18 · Столбцы `INCLUDE`](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · Источники `LATERAL`](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-LATERAL)
- [PostgreSQL 18 · `indexes-partial`](https://www.postgresql.org/docs/18/indexes-partial.html)
- [PostgreSQL 18 · `indexes-expressional`](https://www.postgresql.org/docs/18/indexes-expressional.html)
- [PostgreSQL 18 · `sql-prepare`](https://www.postgresql.org/docs/18/sql-prepare.html)
- [PostgreSQL 18 · `sql-createindex`](https://www.postgresql.org/docs/18/sql-createindex.html)

## Self-Study Prompts

Проект с одним частичным индексом на каждый код клиента растет до тысячи индексов. Оцени работу планировщика и предложи проверку с одним составным ключом.

[К оглавлению](README.md)
