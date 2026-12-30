# Дальнейшее чтение

## Какие границы допускает PostgreSQL

В описании `SELECT` найди ограничения на `frame_start` и `frame_end`. Сравни `ROWS BETWEEN CURRENT ROW AND 1 PRECEDING` и `ROWS BETWEEN 0 PRECEDING AND 1 PRECEDING`. Почему одно выражение запрещено, хотя второе тоже не может включить ни одной строки?

## Дополнительный ключ сортировки

Задай две записи в один момент и ещё одну минутой позже. По очереди добавь идентификатор в сортировку каждого из трёх режимов со смещением. Где станет однозначным выбор строки, где изменится состав групп, а где запрос вообще не выполнится?

## Источники

- [PostgreSQL 18 · Сбор значений в массив с помощью array_agg](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [PostgreSQL 18 · Синтаксис оконных вызовов и границ рамки](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18 · Порядок обработки SELECT и предложение WINDOW](https://www.postgresql.org/docs/18/sql-select.html)
- [PostgreSQL 18 · Оконные функции, их аргументы и типы результатов](https://www.postgresql.org/docs/18/functions-window.html)
- [PostgreSQL 18 · Операции с датами, временем и интервалами](https://www.postgresql.org/docs/18/functions-datetime.html)
- [Postgres Pro · Оконные вызовы и рамки](https://postgrespro.ru/docs/postgresql/18/sql-expressions)

[К оглавлению](README.md)
