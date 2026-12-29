# Что читать дальше

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)

---

## Long Read

В документации PostgreSQL 18 о `LIKE` разбери пример разбиения строки на части при недетерминированном сравнении. Сопоставь ограничения `LIKE`, `ILIKE` и регулярных выражений. В лексической главе найди роль `standard_conforming_strings`.

## Sources

PostgreSQL 18:

- [Шаблоны, сопоставление и ESCAPE](https://www.postgresql.org/docs/18/functions-matching.html).
- [Имена, литералы, комментарии и приоритет операторов](https://www.postgresql.org/docs/18/sql-syntax-lexical.html).
- [Операции со строками](https://www.postgresql.org/docs/18/functions-string.html).
- [Сравнения и предикаты](https://www.postgresql.org/docs/18/functions-comparison.html).

## Self-Study Prompts

1. Проверь разницу между обычным литералом и литералом с префиксом `E` при записи обратной косой черты.
2. Дай пример, в котором `btrim` стирает значимый признак кода и расширяет выборку. Где следует зафиксировать допустимость такой обработки?

---

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)
