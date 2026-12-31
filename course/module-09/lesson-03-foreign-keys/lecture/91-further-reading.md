# Дальнейшее чтение

## Удаление и восстановление родительской строки

Сравни в `CREATE TABLE` действия `RESTRICT` и `NO ACTION`, а в `SET CONSTRAINTS` найди правило переключения к немедленной проверке. На строку родительской таблицы ссылается другая строка. В одной транзакции родительскую строку удаляют и снова вставляют с прежним ключом. Для каждого действия определи, дойдёт ли выполнение до второй команды и когда сервер проверит ссылку. Рассмотри немедленную и отложенную проверку там, где она допустима.

## Порядок столбцов индекса

В разделе о многоколоночных индексах найди правило для равенства по начальным столбцам B-tree. Сравни поиск по паре `(shop,article)` и поиск по одному магазину при индексе `(article,shop)`. Предложи для модуля 12 опыт, который покажет, можно ли использовать этот индекс и даст ли он выигрыш во времени.

## Источники

- [PostgreSQL 18 · Проверки, ключи и ссылочная целостность](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · Рекурсивный запрос и обнаружение циклов](https://www.postgresql.org/docs/18/queries-with.html#QUERIES-WITH-CYCLE)
- [PostgreSQL 18 · CREATE TABLE: столбцы и ограничения](https://www.postgresql.org/docs/18/sql-createtable.html)
- [PostgreSQL 18 · SET CONSTRAINTS: момент проверки](https://www.postgresql.org/docs/18/sql-set-constraints.html)
- [PostgreSQL 18 · Каталог ограничений pg_constraint](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
- [PostgreSQL 18 · Многоколоночные индексы](https://www.postgresql.org/docs/18/indexes-multicolumn.html)

[К оглавлению](README.md)
