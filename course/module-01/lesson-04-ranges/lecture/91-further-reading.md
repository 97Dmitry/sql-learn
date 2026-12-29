# Что читать дальше

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)

---

## Long Read

В описании временных типов найди, как PostgreSQL определяет тип литерала до разбора смещения. Сравни с правилами сопоставления даты и момента. В документации предикатов разбери, как парсер распознаёт `AND` внутри `BETWEEN`.

## Sources

PostgreSQL 18:

- [Сравнения и предикаты](https://www.postgresql.org/docs/18/functions-comparison.html).
- [Дата, время, часовые пояса и форматы](https://www.postgresql.org/docs/18/datatype-datetime.html).
- [Преобразование моментов и календарных дат](https://www.postgresql.org/docs/18/functions-datetime.html).
- [Таблицы истинности](https://www.postgresql.org/docs/18/functions-logical.html).

## Self-Study Prompts

1. Подбери границы двух соседних рабочих смен, одна из которых пересекает полночь. Покажи случай, где отбор по календарной дате даёт другой ответ.
2. Сравни явную метку `TIMESTAMP` с `TIMESTAMPTZ` при наличии смещения в тексте. Укажи, какая информация сохранится.

---

[Оглавление](README.md) · [← Самопроверка](90-self-check.md) · [Практика →](../practices/practice-01.md)
