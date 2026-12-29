# Что читать дальше

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)

---

## Long Read

Сравни раздел `LIMIT` в описании `SELECT` с главой о постраничной выдаче. Найди ограничение совместного применения `WITH TIES` и `SKIP LOCKED`. Объясни, почему сервер должен найти и пропущенные при большом смещении строки.

## Sources

PostgreSQL 18:

- [Синтаксис и обработка SELECT](https://www.postgresql.org/docs/18/sql-select.html).
- [Границы выдачи и стоимость смещения](https://www.postgresql.org/docs/18/queries-limit.html).
- [Ключи сортировки и их разрешение](https://www.postgresql.org/docs/18/queries-order.html).
- [Сравнение конструкторов строк](https://www.postgresql.org/docs/18/functions-comparisons.html#ROW-WISE-COMPARISON).
- [Источники строк и отбор](https://www.postgresql.org/docs/18/queries-table-expressions.html).
- [Коды ошибок PostgreSQL](https://www.postgresql.org/docs/18/errcodes-appendix.html).

## Self-Study Prompts

1. Сравни `LIMIT ALL`, `LIMIT NULL`, `OFFSET NULL` и нулевую квоту на одном маленьком наборе.
2. Построй шкалу, на которой границы страницы и группы совпадают, затем измени ровно одно значение. Какие обещания интерфейса придётся пересмотреть?

---

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)
