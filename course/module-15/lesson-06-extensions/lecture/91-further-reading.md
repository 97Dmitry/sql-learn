# Дальнейшее чтение

## Передача выражений удалённому серверу

В документации `postgres_fdw` найди требования к функциям и операторам из расширений. Сравни условия, которые обёртка вправе передать источнику, с теми, которые она должна проверить локально. Как изменится результат, если на двух серверах одноимённые функции по-разному обрабатывают крайнее значение?

## Источники

- [Устройство и обновление расширений](https://www.postgresql.org/docs/18/extend-extensions.html)
- [CREATE EXTENSION и права установки](https://www.postgresql.org/docs/18/sql-createextension.html)
- [ALTER EXTENSION и переход между версиями](https://www.postgresql.org/docs/18/sql-alterextension.html)
- [Список доступных расширений](https://www.postgresql.org/docs/18/view-pg-available-extensions.html)
- [Требования отдельных версий](https://www.postgresql.org/docs/18/view-pg-available-extension-versions.html)
- [postgres_fdw: планирование и транзакции](https://www.postgresql.org/docs/18/postgres-fdw.html)
- [Определение внешней таблицы](https://www.postgresql.org/docs/18/sql-createforeigntable.html)
- [Поиск по триграммам](https://www.postgresql.org/docs/18/pgtrgm.html)
- [Классы операторов btree_gin](https://www.postgresql.org/docs/18/btree-gin.html)
- [Классы операторов btree_gist](https://www.postgresql.org/docs/18/btree-gist.html)
- [Функции pgcrypto](https://www.postgresql.org/docs/18/pgcrypto.html)
- [Дополнительные способы генерации UUID](https://www.postgresql.org/docs/18/uuid-ossp.html)
- [Встроенные функции UUID](https://www.postgresql.org/docs/18/functions-uuid.html)
- [PostGIS: расстояние в ST_DWithin](https://postgis.net/docs/ST_DWithin.html)
- [TimescaleDB: версии и устройство проекта](https://github.com/timescale/timescaledb)

## Проверка пространственного поиска после восстановления

После восстановления запрос по радиусу вернул другой набор точек. Выбери точки с известными координатами и расстояниями. Как проверить по отдельности порядок координат, единицы измерения, систему координат и версии зависимостей? Какие различия между `geometry` и `geography` нужно учесть, прежде чем сравнивать результаты?

[К оглавлению](README.md)
