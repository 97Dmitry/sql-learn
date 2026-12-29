# Дополнительное чтение

## Что меняется при вставке строки

Прочитай в документации GIN о `fastupdate`, а в описании BRIN — о создании сводок для новых диапазонов. Сопоставь две вставки: товар с десятью разными тегами и событие с одним временем. Где поиск должен учитывать ещё не обработанные записи и как PostgreSQL избегает потери совпадений?

## Сводки для запоздавших событий

Представь журнал, в котором на каждые сто сегодняшних записей приходится одна за прошлый месяц. Нарисуй границы minmax и minmax-multi для одного диапазона. В каких случаях второй вариант позволит пропустить чтение? Спланируй сравнение на одних и тех же данных и выбери показатели для оценки повторных проверок.

## Источники

- [Е. В. Рогов. PostgreSQL 18 изнутри · методы доступа GiST, SP-GiST, GIN и BRIN](https://postgrespro.ru/education/books/internals)
- [PostgreSQL 18 · Типы индексов](https://www.postgresql.org/docs/18/indexes-types.html)
- [PostgreSQL 18 · Устройство и обновление GIN](https://www.postgresql.org/docs/18/gin.html)
- [PostgreSQL 18 · Операторы и индексация JSONB](https://www.postgresql.org/docs/18/datatype-json.html)
- [PostgreSQL 18 · Операторные классы GiST](https://www.postgresql.org/docs/18/gist.html)
- [PostgreSQL 18 · Разбиение пространства в SP-GiST](https://www.postgresql.org/docs/18/spgist.html)
- [PostgreSQL 18 · Сводки диапазонов BRIN](https://www.postgresql.org/docs/18/brin.html)
- [PostgreSQL 18 · Как читать план и результаты повторной проверки](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · Показатели BUFFERS в EXPLAIN](https://www.postgresql.org/docs/18/sql-explain.html)
- [PostgreSQL 18 · Поиск по хеш-кодам](https://www.postgresql.org/docs/18/hash-index.html)
- [PostgreSQL 18 · Геометрические операторы и расстояния](https://www.postgresql.org/docs/18/functions-geometry.html)

[К оглавлению](README.md)
