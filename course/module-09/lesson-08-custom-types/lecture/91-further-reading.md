# Дальнейшее чтение

## Новая проверка у существующего домена

Сопоставь `CREATE DOMAIN` и `ALTER DOMAIN`. Пусть верхнюю границу скидки снижают со 100 до 80, а в одной из таблиц осталась скидка 90. Выясни, как проверить значения сразу в нескольких таблицах и чем эта операция отличается от приведения одного выражения к домену.

## Общий справочник для двух приложений

По `CREATE TYPE` и `ALTER TYPE` установи, какие изменения перечисления можно провести без замены типа. В двух приложениях есть метка `ready`, но в первом она означает готовность к отправке, во втором — к выдаче. Спроектируй переход к справочнику так, чтобы для старого события можно было восстановить исходную метку, её место в прежнем порядке и смысл в конкретном приложении.

## Источники

- [PostgreSQL 18 · Определение домена](https://www.postgresql.org/docs/18/sql-createdomain.html)
- [PostgreSQL 18 · Изменение ограничений домена](https://www.postgresql.org/docs/18/sql-alterdomain.html)
- [PostgreSQL 18 · Составные типы и обращение к полям](https://www.postgresql.org/docs/18/rowtypes.html)
- [PostgreSQL 18 · Значения и порядок перечисления](https://www.postgresql.org/docs/18/datatype-enum.html)
- [PostgreSQL 18 · Объявление типа](https://www.postgresql.org/docs/18/sql-createtype.html)
- [PostgreSQL 18 · Изменение типа и добавление меток](https://www.postgresql.org/docs/18/sql-altertype.html)
- [PostgreSQL 18 · Выбор общего типа в UNION и CASE](https://www.postgresql.org/docs/18/typeconv-union-case.html)

[К оглавлению](README.md)
