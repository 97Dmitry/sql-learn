# Что читать дальше

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)

---

Прочитай [раздел 7.6 о LIMIT и OFFSET](https://postgrespro.ru/docs/postgresql/18/queries-limit). Выясни, как размер страницы влияет на выбор плана и почему без `ORDER BY` смена плана может изменить порядок строк. Сравни объём работы при `LIMIT 10` и `LIMIT 10 OFFSET 100000` в таблице из миллиона строк.

В описании `SELECT` найди стандартную форму `FETCH`. Проверь, что означает отсутствие числа, как определяется ничья и какое ограничение действует для `SKIP LOCKED`. В разделе о сравнении строк проследи, почему в примере `ROW(1,2,NULL) < ROW(1,3,0)` результат известен.

## Источники

- [Ограничение числа строк и смещение](https://postgrespro.ru/docs/postgresql/18/queries-limit) · [Оригинал раздела 7.6](https://www.postgresql.org/docs/18/queries-limit.html).
- [SELECT: синтаксис OFFSET и FETCH](https://postgrespro.ru/docs/postgresql/18/sql-select) · [Оригинал описания SELECT](https://www.postgresql.org/docs/18/sql-select.html).
- [Порядок сравнения нескольких ключей](https://www.postgresql.org/docs/18/queries-order.html).
- [Сравнение строк по отдельным полям](https://www.postgresql.org/docs/18/functions-comparisons.html#ROW-WISE-COMPARISON).
- [Подзапрос в FROM и фильтрация в WHERE](https://www.postgresql.org/docs/18/queries-table-expressions.html).
- [Коды ошибок PostgreSQL 18](https://www.postgresql.org/docs/18/errcodes-appendix.html).

## Размер страницы и число возвращённых строк

1. На одном наборе из трёх строк сравни `LIMIT ALL`, `LIMIT NULL`, `OFFSET NULL` и `LIMIT 0`. В каких случаях меняется число строк? Затем сравни `LIMIT NULL OFFSET 1` и `LIMIT 1 OFFSET NULL`. Объясни, почему перестановка значений меняет результат.
2. Разбей список цен `10, 20, 20, 30, 40, 50` на страницы по три строки. Замени 30 на 20. Можно ли по-прежнему сохранять все одинаковые цены на одной странице, заполнять первую страницу и не превышать её размер?

---

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)
