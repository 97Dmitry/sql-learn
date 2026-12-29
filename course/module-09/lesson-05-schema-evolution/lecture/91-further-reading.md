# Дальнейшее чтение

## Ожидание и перезапись таблицы

Сверь описание `ALTER TABLE` с таблицей совместимости блокировок и разделом об особенностях MVCC. Сравни смену значения по умолчанию, проверку существующих строк и преобразование с перезаписью. В каком случае длительный запрос другого сеанса способен задержать короткую команду, даже если ей не придётся читать ни одной строки?

## Повторяющийся час

При переводе часов назад местное время 02:30 встретилось дважды. В таблице сохранено только местное время типа `timestamp`. Какие сведения нужно получить до перехода к `timestamptz` через `USING`? Придумай проверку, которая различит два события, даже если после обратного преобразования оба снова дадут 02:30.

## Источники

- [PostgreSQL 18 · ALTER TABLE: синтаксис, блокировки и проверка данных](https://www.postgresql.org/docs/18/sql-altertable.html)
- [PostgreSQL 18 · Изменение структуры таблиц](https://www.postgresql.org/docs/18/ddl-alter.html)
- [PostgreSQL 18 · Режимы блокировок и их совместимость](https://www.postgresql.org/docs/18/explicit-locking.html)
- [PostgreSQL 18 · Каталог ограничений pg_constraint](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
- [PostgreSQL 18 · Сведения о столбцах в pg_attribute](https://www.postgresql.org/docs/18/catalog-pg-attribute.html)
- [PostgreSQL 18 · Изменения в версии 18](https://www.postgresql.org/docs/18/release-18.html)

[К оглавлению](README.md)
