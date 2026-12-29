# Урок 01.01. SELECT, FROM и выражения в результате

В счёте на двух строках может стоять одна цена. Как получить обе строки, поменять заголовки и не потерять часть подписи при пропуске данных? Начнём с того, что именно представляет одна строка результата.

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Канонический каркас запроса](01-query-skeleton.md)
- [Definitions](01-query-skeleton.md#definitions)
- [Первый запуск](01-query-skeleton.md#первый-запуск)
- [Имена и литералы](01-query-skeleton.md#имена-и-литералы)
- [Syntax and Forms](01-query-skeleton.md#syntax-and-forms)
- [Вход из нескольких значений](01-query-skeleton.md#вход-из-нескольких-значений)

### [Логическая модель обработки запроса](02-logical-model.md)
- [Logical Model](02-logical-model.md#logical-model)
- [Advanced Notes](02-logical-model.md#advanced-notes)

### [SELECT как слой конструирования результата](03-select-expressions.md)
- [SELECT как слой конструирования результата](03-select-expressions.md#select-как-слой-конструирования-результата)
- [Core Examples](03-select-expressions.md#core-examples)
- [В `SELECT` можно и нужно делать больше](03-select-expressions.md#в-select-можно-и-нужно-делать-больше)
- [Что считается хорошей дисциплиной `SELECT`](03-select-expressions.md#что-считается-хорошей-дисциплиной-select)
- [Условные значения: `CASE`](03-select-expressions.md#условные-значения-case)
- [Logical Model](03-select-expressions.md#logical-model)
- [Числа, признаки и пропуски](03-select-expressions.md#числа-признаки-и-пропуски)
- [`NULL` в вычисляемых выражениях](03-select-expressions.md#null-в-вычисляемых-выражениях)
- [Формат подписи и части строки](03-select-expressions.md#формат-подписи-и-части-строки)
- [Advanced Note: видимость псевдонимов](03-select-expressions.md#advanced-note-видимость-псевдонимов)

### [Дисциплина SQL-файла](04-sql-file-discipline.md)
- [Практическая дисциплина SQL-файла](04-sql-file-discipline.md#практическая-дисциплина-sql-файла)
- [Самодостаточность](04-sql-file-discipline.md#самодостаточность)
- [Почему это важно](04-sql-file-discipline.md#почему-это-важно)
- [Инженерное замечание](04-sql-file-discipline.md#инженерное-замечание)

### [Контракт результата](05-result-contract.md)
- [Definitions](05-result-contract.md#definitions)
- [Пример логической ошибки без нарушения синтаксиса](05-result-contract.md#пример-логической-ошибки-без-нарушения-синтаксиса)
- [Практическое правило](05-result-contract.md#практическое-правило)

### [Проверка формы вывода](06-pitfalls.md)
- [Hidden Pitfalls](06-pitfalls.md#hidden-pitfalls)
- [Counterexamples and Anti-Patterns](06-pitfalls.md#counterexamples-and-anti-patterns)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

[Выжимка](../summary.md) · [Карта урока](../topics.md) · [Практика](../practices/practice-01.md) · [Модуль 01](../../README.md)
