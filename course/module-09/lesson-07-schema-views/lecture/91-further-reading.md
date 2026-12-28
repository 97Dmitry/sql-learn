# Дальнейшее чтение

## Long Read

Прочти о `security_invoker`, `security_barrier`, ограничениях обновляемости и временном пути при `REFRESH`. Сравни с безопасным выбором имен в функции от имени владельца.

## Sources

- [PostgreSQL 18 · `ddl-schemas`](https://www.postgresql.org/docs/18/ddl-schemas.html)
- [PostgreSQL 18 · `sql-createview`](https://www.postgresql.org/docs/18/sql-createview.html)
- [PostgreSQL 18 · `sql-creatematerializedview`](https://www.postgresql.org/docs/18/sql-creatematerializedview.html)
- [PostgreSQL 18 · `sql-refreshmaterializedview`](https://www.postgresql.org/docs/18/sql-refreshmaterializedview.html)
- [PostgreSQL 18 · `rules-materializedviews`](https://www.postgresql.org/docs/18/rules-materializedviews.html)
- [PostgreSQL 18 · `functions-info`](https://www.postgresql.org/docs/18/functions-info.html)

## Self-Study Prompts

Спроектируй политику «отставание не более 10 минут». Что показывать при длительном обновлении, отказе или отсутствии данных? Какой контракт проверит потребитель?

[К оглавлению](README.md)
