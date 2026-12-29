# Урок 01.04. Диапазоны, BETWEEN и границы времени

Два ежемесячных отчёта должны учесть заказ на стыке месяцев ровно один раз. Разберём, какие границы заданы числами, какие — датами и где нужен часовой пояс.

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Включённые, обратные и неизвестные границы](01-bounds.md)
- [Definitions](01-bounds.md#definitions)
- [BETWEEN и мышление диапазонами](01-bounds.md#between-и-мышление-диапазонами)
- [Syntax and Forms](01-bounds.md#syntax-and-forms)
- [Core Examples](01-bounds.md#core-examples)
- [Где `BETWEEN` уместен](01-bounds.md#где-between-уместен)
- [Перевернутые границы: `BETWEEN` их не сортирует](01-bounds.md#перевернутые-границы-between-их-не-сортирует)
- [`NOT BETWEEN` и `NULL`](01-bounds.md#not-between-и-null)
- [Logical Model](01-bounds.md#logical-model)
- [Counterexamples and Anti-Patterns](01-bounds.md#counterexamples-and-anti-patterns)

### [Календарная дата и момент времени](02-periods.md)
- [Где лучше писать явные границы](02-periods.md#где-лучше-писать-явные-границы)
- [Оговорка: граница из `date` зависит от часового пояса сессии](02-periods.md#оговорка-граница-из-date-зависит-от-часового-пояса-сессии)
- [Когда два периода пересекаются](02-periods.md#когда-два-периода-пересекаются)
- [Advanced Notes](02-periods.md#advanced-notes)
- [Hidden Pitfalls](02-periods.md#hidden-pitfalls)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

[Выжимка](../summary.md) · [Карта урока](../topics.md) · [Практика](../practices/practice-01.md) · [Модуль 01](../../README.md)
