# Дополнительное чтение

## Повторный поиск внутри диапазона

В разделе о составных индексах найди пример `(a,b,c)` с `a=5 AND b>=42 AND c<77`. Пусть у каждого `b` значения `c` идут от 1 до 1000. В какой момент можно перейти к следующему `b`? Сколько записей удастся пропустить в каждой полной группе?

## Один индекс на каждого клиента

Предположим, что в базе тысяча клиентов. Сравни два варианта индексации. В первом для каждого клиента создан отдельный частичный индекс, во втором используется один составной индекс для всех клиентов. В разделе о частичных индексах выясни, какие предикаты проверит планировщик. Предложи способ раздельно оценить время планирования и время поиска без создания тысячи объектов.

## Источники

- [PostgreSQL 18 · Составные индексы и skip scan](https://www.postgresql.org/docs/18/indexes-multicolumn.html)
- [PostgreSQL 18 · Сортировка по нескольким ключам](https://www.postgresql.org/docs/18/indexes-ordering.html)
- [PostgreSQL 18 · Неключевые столбцы](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · Зависимые источники LATERAL](https://www.postgresql.org/docs/18/queries-table-expressions.html#QUERIES-LATERAL)
- [PostgreSQL 18 · Предикат частичного индекса](https://www.postgresql.org/docs/18/indexes-partial.html)
- [PostgreSQL 18 · Индексы по выражениям](https://www.postgresql.org/docs/18/indexes-expressional.html)
- [PostgreSQL 18 · Индивидуальные и общие планы](https://www.postgresql.org/docs/18/sql-prepare.html)
- [PostgreSQL 18 · Требования к функциям индекса](https://www.postgresql.org/docs/18/sql-createindex.html)

[К оглавлению](README.md)
