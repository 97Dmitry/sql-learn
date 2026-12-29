# Что читать дальше

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)

---

## Long Read

Прочти в `SELECT` раздел о списке вывода и сопоставь логическое место проекции с моментом фактического вычисления выражений. В разделе о `CASE` найди исключение, связанное с планированием констант.

## Sources

PostgreSQL 18:

- [Имена, литералы, комментарии и приоритет операторов](https://www.postgresql.org/docs/18/sql-syntax-lexical.html).
- [Источники строк и отбор](https://www.postgresql.org/docs/18/queries-table-expressions.html).
- [Список вывода и имена столбцов](https://www.postgresql.org/docs/18/queries-select-lists.html).
- [Табличный конструктор VALUES](https://www.postgresql.org/docs/18/queries-values.html).
- [Синтаксис и обработка SELECT](https://www.postgresql.org/docs/18/sql-select.html).
- [Функции и операторы: разделы по типам и видам выражений](https://www.postgresql.org/docs/18/functions.html).
- [Условные выражения и пределы ленивого вычисления](https://www.postgresql.org/docs/18/functions-conditional.html).
- [Операции со строками](https://www.postgresql.org/docs/18/functions-string.html).
- [Дата, время, часовые пояса и форматы](https://www.postgresql.org/docs/18/datatype-datetime.html).
- [Коды ошибок PostgreSQL](https://www.postgresql.org/docs/18/errcodes-appendix.html).

## Self-Study Prompts

1. Проверь, какое имя получит выражение без `AS` у константы, столбца и вызова функции. Что сломается при замене выражения в отчёте?
2. Сравни деление двух целых и деление с десятичным операндом. На каких данных разница совершенно незаметна?

---

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)
