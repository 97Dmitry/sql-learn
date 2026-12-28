# Дальнейшее чтение

## Long Read

Прочти раздел о действиях внешнего ключа и сопоставь `RESTRICT` с `NO ACTION` при удалении с последующим восстановлением в пределах одной транзакции.

## Sources

- [PostgreSQL 18 · `ddl-constraints`](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · Рекурсивный запрос и обнаружение циклов](https://www.postgresql.org/docs/18/queries-with.html#QUERIES-WITH-CYCLE)
- [PostgreSQL 18 · `sql-createtable`](https://www.postgresql.org/docs/18/sql-createtable.html)
- [PostgreSQL 18 · `sql-set-constraints`](https://www.postgresql.org/docs/18/sql-set-constraints.html)
- [PostgreSQL 18 · `catalog-pg-constraint`](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
- [PostgreSQL 18 · `indexes-multicolumn`](https://www.postgresql.org/docs/18/indexes-multicolumn.html)

## Self-Study Prompts

Когда индекс `(article,shop)` поддерживает проверку пары `(shop,article)` по равенству, но неудобен для проверки одного магазина? Предложи опыт для модуля 12.

[К оглавлению](README.md)
