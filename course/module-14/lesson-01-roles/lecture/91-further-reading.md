# Документация и самостоятельная работа

## Членство в нескольких группах

В разделе о членстве проследи, как меняется набор прав `joe` после каждого `SET ROLE`. Нарисуй пути от роли входа к группам. Отметь на каждом пути, какие привилегии доступны сразу, а для каких нужно сменить роль. Сопоставь прогноз с описанием `pg_has_role`.

## Права после смены владельца

Разбери на бумаге две миграции: в первой таблицу создал её будущий владелец, во второй её создал другой пользователь, а затем передал владельцу. У них разные начальные права для читателя. Какие сведения понадобятся, чтобы объяснить различия в доступе, если текущий владелец уже одинаков? Что проверит сам читатель, а что нужно выяснить у исполнителя миграции?

## Источники

- [PostgreSQL 18 · Управление ролями базы данных](https://www.postgresql.org/docs/18/user-manag.html)
- [PostgreSQL 18 · Атрибуты ролей](https://www.postgresql.org/docs/18/role-attributes.html)
- [PostgreSQL 18 · Членство и наследование привилегий](https://www.postgresql.org/docs/18/role-membership.html)
- [PostgreSQL 18 · Владельцы объектов и виды привилегий](https://www.postgresql.org/docs/18/ddl-priv.html)
- [PostgreSQL 18 · GRANT: выдача прав и членства](https://www.postgresql.org/docs/18/sql-grant.html)
- [PostgreSQL 18 · REVOKE: отзыв прав и зависимые разрешения](https://www.postgresql.org/docs/18/sql-revoke.html)
- [PostgreSQL 18 · Права по умолчанию для новых объектов](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html)
- [PostgreSQL 18 · Сведения о сеансе, ролях и правах доступа](https://www.postgresql.org/docs/18/functions-info.html)

[К оглавлению](README.md)
