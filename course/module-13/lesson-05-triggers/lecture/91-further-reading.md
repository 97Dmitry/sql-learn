# Дальнейшее чтение

## Long Read

Сопоставь `BEFORE`, обычные `AFTER` и отложенные ограничения. Изучи специальные случаи перемещения строки между секциями и обработки конфликта уникальности.
Проследи две зависимости чтения и записи между авторами дерева. Для подписчика отдельно нарисуй порядок фиксации `LISTEN`, первого снимка, фиксации отправителя и завершения транзакции слушателя.

## Sources

- [PostgreSQL 18 · `trigger-definition`](https://www.postgresql.org/docs/18/trigger-definition.html)
- [PostgreSQL 18 · Видимость изменений в триггере](https://www.postgresql.org/docs/18/trigger-datachanges.html)
- [PostgreSQL 18 · Изоляция транзакций](https://www.postgresql.org/docs/18/transaction-iso.html)
- [PostgreSQL 18 · Повтор транзакций после конфликта](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html)
- [PostgreSQL 18 · `LISTEN` и первое чтение](https://www.postgresql.org/docs/18/sql-listen.html)
- [PostgreSQL 18 · `NOTIFY`, `pg_notify` и свёртка](https://www.postgresql.org/docs/18/sql-notify.html)
- [PostgreSQL 18 · `sql-createtrigger`](https://www.postgresql.org/docs/18/sql-createtrigger.html)
- [PostgreSQL 18 · `plpgsql-trigger`](https://www.postgresql.org/docs/18/plpgsql-trigger.html)
- [PostgreSQL 18 · `sql-altertable`](https://www.postgresql.org/docs/18/sql-altertable.html)
- [PostgreSQL 18 · `catalog-pg-trigger`](https://www.postgresql.org/docs/18/catalog-pg-trigger.html)

## Self-Study Prompts

Может ли владелец таблицы гарантировать независимость собственного журнала? Какую часть задачи решают ограничения и что останется документировать для приложения?
Что изменится, если блок слушателя начат на `REPEATABLE READ`? Где хранить подтверждения для двух независимых подписчиков?

[К оглавлению](README.md)
