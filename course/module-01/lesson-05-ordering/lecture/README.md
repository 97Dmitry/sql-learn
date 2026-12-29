# Урок 01.05. ORDER BY: приоритеты и полный порядок

Нужно показать заявки в порядке обслуживания. У многих заявок совпадает время, часть приоритетов неизвестна. Как превратить правило очереди в однозначную последовательность?

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Приоритеты сортировки и пропуски](01-order-by.md)
- [Definitions](01-order-by.md#definitions)
- [Syntax and Forms](01-order-by.md#syntax-and-forms)
- [ORDER BY и детерминизм](01-order-by.md#order-by-и-детерминизм)
- [Порядок значений внутри типа](01-order-by.md#порядок-значений-внутри-типа)
- [Куда попадает NULL при сортировке](01-order-by.md#куда-попадает-null-при-сортировке)
- [Практическое правило: писать размещение `NULL` явно](01-order-by.md#практическое-правило-писать-размещение-null-явно)
- [Advanced Notes](01-order-by.md#advanced-notes)
- [Logical Model](01-order-by.md#logical-model)
- [Core Examples](01-order-by.md#core-examples)

### [Имена, выражения и текст в сортировке](02-sort-expressions.md)
- [К какому полю относится имя](02-sort-expressions.md#к-какому-полю-относится-имя)
- [Counterexamples and Anti-Patterns](02-sort-expressions.md#counterexamples-and-anti-patterns)
- [Порядок текста](02-sort-expressions.md#порядок-текста)
- [Hidden Pitfalls](02-sort-expressions.md#hidden-pitfalls)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

[Выжимка](../summary.md) · [Карта урока](../topics.md) · [Практика](../practices/practice-01.md) · [Модуль 01](../../README.md)
