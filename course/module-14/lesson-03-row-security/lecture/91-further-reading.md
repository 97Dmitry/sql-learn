# Документация и самостоятельная работа

## Политики при конфликте ключей

В таблицах справки `CREATE POLICY` сравни обычный `UPDATE` и ветвь `ON CONFLICT DO UPDATE`. Найди случай, когда конфликт со скрытой строкой приводит к ошибке вместо пропуска. Отдельно проследи, какую проверку может добавить `RETURNING`.

## Уникальность среди скрытых строк

Рассмотри таблицу, в которой номер заявки уникален для всех пользователей. Один пользователь не видит чужой заявки, но получает ошибку при попытке занять её номер. Какие сведения можно вывести из этой ошибки? Как изменится смысл ограничения, если сделать уникальной пару из автора и номера?

## Источники

- [PostgreSQL 18 · Защита на уровне строк](https://www.postgresql.org/docs/18/ddl-rowsecurity.html)
- [PostgreSQL 18 · CREATE POLICY: условия отбора и проверки](https://www.postgresql.org/docs/18/sql-createpolicy.html)
- [PostgreSQL 18 · ALTER TABLE: изменение свойств таблиц и столбцов](https://www.postgresql.org/docs/18/sql-altertable.html)
- [PostgreSQL 18 · CREATE VIEW: права владельца и вызывающего](https://www.postgresql.org/docs/18/sql-createview.html)
- [PostgreSQL 18 · Сведения о сеансе, ролях и правах доступа](https://www.postgresql.org/docs/18/functions-info.html)

[К оглавлению](README.md)
