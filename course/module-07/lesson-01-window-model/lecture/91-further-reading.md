# Дальнейшее чтение

## Обычный агрегат внутри оконного

Прочитай раздел об обработке окон после группировки. В записи `sum(sum(quantity)) OVER ()` укажи, какие строки получает каждая `sum`. Почему на том же уровне запроса нельзя поменять местами обычный и оконный агрегаты?

## Два разбиения в одном запросе

У двух покупателей из одной страны по одному заказу. Одно окно считает заказы покупателя, другое — заказы страны. Сравни результаты, если выбрать одного покупателя сначала во внутреннем, затем только во внешнем запросе. Для какого из двух окон перенос условия безопасен?

## Источники

- [PostgreSQL 18 · Введение в оконные функции](https://www.postgresql.org/docs/18/tutorial-window.html)
- [PostgreSQL 18 · Обработка окон после группировки](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL 18 · Синтаксис оконных вызовов и границ рамки](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18 · Оконные функции, их аргументы и типы результатов](https://www.postgresql.org/docs/18/functions-window.html)
- [PostgreSQL 18 · Порядок обработки SELECT и предложение WINDOW](https://www.postgresql.org/docs/18/sql-select.html)
- [Postgres Pro · Оконные функции на примере зарплат](https://postgrespro.ru/docs/postgresql/18/tutorial-window)

[К оглавлению](README.md)
