# Дополнительное чтение

## Остановка чтения после первых N совпадений

В разделах об упорядочении и `EXPLAIN` сравни чтение индекса с сортировкой, которая хранит только лучшие N строк. Для каждого способа определи, сколько кандидатов нужно просмотреть и сколько оставить в памяти. Что изменится, если дополнительный фильтр отбрасывает первые 10 000 записей индекса?

## Столбец нужен только для фильтра

Рассмотри индекс по времени с дополнительным номером события. Запрос выводит только номер и время, но проверяет ещё и сумму. Изменится ли возможность сканирования только по индексу, если убрать время из результата? Сравни прогноз с вариантом, в котором убрано условие по сумме.

## Источники

- [Е. В. Рогов. PostgreSQL 18 изнутри · индексное сканирование и B-дерево](https://postgrespro.ru/education/books/internals)
- [PostgreSQL 18 · Методы доступа](https://www.postgresql.org/docs/18/indexes-types.html)
- [PostgreSQL 18 · Порядок сканирования и NULL](https://www.postgresql.org/docs/18/indexes-ordering.html)
- [PostgreSQL 18 · Покрывающие индексы](https://www.postgresql.org/docs/18/indexes-index-only-scans.html)
- [PostgreSQL 18 · Создание индекса и INCLUDE](https://www.postgresql.org/docs/18/sql-createindex.html)
- [PostgreSQL 18 · Чтение планов выполнения](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · Режимы EXPLAIN](https://www.postgresql.org/docs/18/sql-explain.html)

[К оглавлению](README.md)
