# Урок 01.02. WHERE, NULL и трёхзначная логика

На витрине надо скрыть товары с плохой оценкой. Что делать с товаром без оценок? Разберём, как переводить такие требования в проверяемый отбор и отличать неизвестное от ложного.

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [От значения к отбору](01-where-and-null.md)
- [Definitions](01-where-and-null.md#definitions)
- [WHERE и трехзначная логика](01-where-and-null.md#where-и-трехзначная-логика)
- [Практическое правило](01-where-and-null.md#практическое-правило)
- [Syntax and Forms](01-where-and-null.md#syntax-and-forms)
- [Пример с `NULL`](01-where-and-null.md#пример-с-null)
- [Булевы поля](01-where-and-null.md#булевы-поля)
- [Logical Model](01-where-and-null.md#logical-model)
- [Core Examples](01-where-and-null.md#core-examples)
- [Counterexamples and Anti-Patterns](01-where-and-null.md#counterexamples-and-anti-patterns)

### [Составные предикаты и отрицание](02-compound.md)
- [Составные условия: AND, OR, NOT](02-compound.md#составные-условия-and-or-not)
- [Приоритет](02-compound.md#приоритет)
- [Почему это ошибка именно бизнес-смысла](02-compound.md#почему-это-ошибка-именно-бизнес-смысла)
- [Практическое правило: скобки вокруг OR-группы](02-compound.md#практическое-правило-скобки-вокруг-or-группы)
- [Трехзначная логика в составных условиях](02-compound.md#трехзначная-логика-в-составных-условиях)
- [AND](02-compound.md#and)
- [OR](02-compound.md#or)
- [NOT и NULL](02-compound.md#not-и-null)
- [Когда на это можно не смотреть](02-compound.md#когда-на-это-можно-не-смотреть)
- [Advanced Notes](02-compound.md#advanced-notes)
- [Hidden Pitfalls](02-compound.md#hidden-pitfalls)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

[Выжимка](../summary.md) · [Карта урока](../topics.md) · [Практика](../practices/practice-01.md) · [Модуль 01](../../README.md)
