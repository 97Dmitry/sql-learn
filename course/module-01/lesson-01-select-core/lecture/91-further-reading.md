# Что читать дальше

[← Оглавление лекции](README.md) · [← Самопроверка](90-self-check.md)

---

## Long Read
1. Прочитай раздел official docs про `SELECT` и обрати внимание именно на `general processing of SELECT`, а не только на synopsis.
2. Прочитай раздел про table expressions и сопоставь его с моделью `FROM -> WHERE -> ...`.
3. Прочитай разделы про pattern matching и зафиксируй различие между `LIKE` и PostgreSQL-specific `ILIKE`.
4. Посмотри на string functions/operators и обрати внимание на разницу между `||`, `concat()` и `concat_ws()`.
5. Зафиксируй для себя, почему `FETCH FIRST` — не экзотика, а стандартный эквивалент `LIMIT`-подобного поведения.

## Sources
- PostgreSQL 18: [имена, литералы и комментарии](https://www.postgresql.org/docs/18/sql-syntax-lexical.html), [коды ошибок](https://www.postgresql.org/docs/18/errcodes-appendix.html).
- PostgreSQL 18: [`SELECT`](https://www.postgresql.org/docs/18/sql-select.html), [`LIMIT`, `FETCH` и `WITH TIES`](https://www.postgresql.org/docs/18/sql-select.html#SQL-LIMIT).
- PostgreSQL 18: [табличные выражения](https://www.postgresql.org/docs/18/queries-table-expressions.html).
- PostgreSQL 18: [функции и операторы](https://www.postgresql.org/docs/18/functions.html), [текст](https://www.postgresql.org/docs/18/functions-string.html), [шаблоны](https://www.postgresql.org/docs/18/functions-matching.html).
- PostgreSQL 18: [стили вывода дат](https://www.postgresql.org/docs/18/datatype-datetime.html#DATETIME-OUTPUT), [параметры сеанса](https://www.postgresql.org/docs/18/functions-admin.html#FUNCTIONS-ADMIN-SET).
- PostgreSQL 18: [предикаты `BETWEEN`, `BETWEEN SYMMETRIC`, `IS DISTINCT FROM`](https://www.postgresql.org/docs/18/functions-comparison.html).

## Self-Study Prompts
1. Проверь по документации, как ведет себя `ILIKE` и является ли он частью стандарта SQL.
2. Сравни `||`, `concat()` и `concat_ws()` на строках, где один из аргументов `NULL`.
3. Найди в docs, можно ли использовать output alias в `ORDER BY`, `GROUP BY`, `WHERE` и почему эти случаи различаются.
4. Посмотри, чем `FETCH FIRST n ROWS ONLY` отличается от `LIMIT n` с точки зрения читаемости и стандарта.
5. Найди примеры, где временной диапазон через `BETWEEN` дает ложное чувство корректности.

---

[← Оглавление лекции](README.md) · [← Самопроверка](90-self-check.md)
