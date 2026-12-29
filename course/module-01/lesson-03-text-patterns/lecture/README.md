# Урок 01.03. Текстовые шаблоны LIKE, ILIKE и ESCAPE

В каталоге есть коды с подчёркиванием и скидки с символом процента. Научимся отделять буквальные знаки от управляющих и проверять границы совпадения.

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Граница строки, длина и регистр](01-matching.md)
- [Definitions](01-matching.md#definitions)
- [Syntax and Forms](01-matching.md#syntax-and-forms)
- [Как расставить `%` влияет на то, что найдется](01-matching.md#как-расставить--влияет-на-то-что-найдется)
- [Counterexamples and Anti-Patterns](01-matching.md#counterexamples-and-anti-patterns)
- [`_` — одиночный символ](01-matching.md#_--одиночный-символ)
- [Logical Model](01-matching.md#logical-model)
- [Core Examples](01-matching.md#core-examples)
- [Пробелы и части кода](01-matching.md#пробелы-и-части-кода)

### [Буквальные символы и ESCAPE](02-escape.md)
- [Экранирование `%` и `_`](02-escape.md#экранирование--и-_)
- [Зачем тогда `ESCAPE`](02-escape.md#зачем-тогда-escape)
- [`LIKE` и `NULL`](02-escape.md#like-и-null)
- [Advanced Notes](02-escape.md#advanced-notes)
- [Hidden Pitfalls](02-escape.md#hidden-pitfalls)
- [Как разобрать незнакомое совпадение](02-escape.md#как-разобрать-незнакомое-совпадение)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

[Выжимка](../summary.md) · [Карта урока](../topics.md) · [Практика](../practices/practice-01.md) · [Модуль 01](../../README.md)
