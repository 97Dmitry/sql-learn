# Дальнейшее чтение

## От суммарного времени к отдельному запуску

В описании `pg_stat_statements` найди ключ записи, начало накопления статистики и счётчики выполнения. Чем отличается дата начала сбора основных показателей от даты начала учёта минимумов и максимумов? Выясни, что произойдёт с интерпретацией двух снимков после сброса одной записи.

## Редкие долгие запросы

По документации `auto_explain` составь план наблюдения без изменения сервера. Как ограничить долю наблюдаемых вызовов и затраты на измерение каждого узла? Какие сведения могут попасть в журнал вместе с планом? Как связать замедление с отдельной группой параметров, если разные значения объединены в одной записи статистики?

## Источники

- [PostgreSQL 18 · Чтение планов `EXPLAIN`](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · Параметры команды `EXPLAIN`](https://www.postgresql.org/docs/18/sql-explain.html)
- [PostgreSQL 18 · Агрегатные функции и процентили](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [PostgreSQL 18 · Статистика операторов в `pg_stat_statements`](https://www.postgresql.org/docs/18/pgstatstatements.html)
- [PostgreSQL 18 · Регистрация планов с `auto_explain`](https://www.postgresql.org/docs/18/auto-explain.html)
- [PostgreSQL 18 · Сбор и чтение статистики сервера](https://www.postgresql.org/docs/18/monitoring-stats.html)

[К оглавлению](README.md)
