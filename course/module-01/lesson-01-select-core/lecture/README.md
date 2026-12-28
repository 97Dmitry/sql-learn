# Урок 01. SELECT, WHERE, ORDER BY, LIMIT

> Лекция разбита по темам. Файлы можно читать подряд как урок или открывать точечно как справочник.
> Поиск по всему курсу — [`course/reference-index.md`](../../../reference-index.md).

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [Почему этот урок важен](00-orientation.md#почему-этот-урок-важен)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Канонический каркас запроса](01-query-skeleton.md)
- [Таблица, строка, столбец и ключ](01-query-skeleton.md#definitions)
- [Первый запуск](01-query-skeleton.md#первый-запуск)
- [Имена и литералы](01-query-skeleton.md#имена-и-литералы)
- [Syntax and Forms](01-query-skeleton.md#syntax-and-forms)

### [Логическая модель обработки запроса](02-logical-model.md)
- [Logical Model](02-logical-model.md#logical-model)
  - [Advanced Notes](02-logical-model.md#advanced-notes)

### [SELECT как слой конструирования результата](03-select-expressions.md)
- [SELECT как слой конструирования результата](03-select-expressions.md#select-как-слой-конструирования-результата)
  - [Core Examples](03-select-expressions.md#core-examples)
  - [Формат подписи и части строки](03-select-expressions.md#формат-подписи-и-части-строки)
  - [В `SELECT` можно и нужно делать больше](03-select-expressions.md#в-select-можно-и-нужно-делать-больше)
  - [Что считается хорошей дисциплиной `SELECT`](03-select-expressions.md#что-считается-хорошей-дисциплиной-select)
  - [Условные значения: CASE](03-select-expressions.md#условные-значения-case)
  - [Logical Model](03-select-expressions.md#logical-model)
  - [`NULL` в вычисляемых выражениях](03-select-expressions.md#null-в-вычисляемых-выражениях)
  - [Advanced Note: Alias Visibility](03-select-expressions.md#advanced-note-alias-visibility)

### [WHERE, составные предикаты и трехзначная логика](04-where-and-null.md)
- [WHERE и трехзначная логика](04-where-and-null.md#where-и-трехзначная-логика)
  - [Практическое правило](04-where-and-null.md#практическое-правило)
  - [Пример с `NULL`](04-where-and-null.md#пример-с-null)
  - [Булевы поля](04-where-and-null.md#булевы-поля)
- [Составные условия: AND, OR, NOT](04-where-and-null.md#составные-условия-and-or-not)
  - [Приоритет](04-where-and-null.md#приоритет)
  - [Почему это ошибка именно бизнес-смысла](04-where-and-null.md#почему-это-ошибка-именно-бизнес-смысла)
  - [Практическое правило: скобки вокруг OR-группы](04-where-and-null.md#практическое-правило-скобки-вокруг-or-группы)
- [Трехзначная логика в составных условиях](04-where-and-null.md#трехзначная-логика-в-составных-условиях)
- [NOT и NULL](04-where-and-null.md#not-и-null)
  - [Когда на это можно не смотреть](04-where-and-null.md#когда-на-это-можно-не-смотреть)

### [Текстовая фильтрация и pattern matching](05-text-matching.md)
- [Текстовая фильтрация и pattern matching](05-text-matching.md#текстовая-фильтрация-и-pattern-matching)
  - [Syntax and Forms](05-text-matching.md#syntax-and-forms)
  - [Как расставить `%` влияет на то, что найдется](05-text-matching.md#как-расставить--влияет-на-то-что-найдется)
  - [Counterexamples and Anti-Patterns](05-text-matching.md#counterexamples-and-anti-patterns)
  - [`_` — одиночный символ](05-text-matching.md#_--одиночный-символ)
  - [Экранирование `%` и `_`](05-text-matching.md#экранирование--и-_)
    - [Зачем тогда `ESCAPE`](05-text-matching.md#зачем-тогда-escape)
  - [`LIKE` и `NULL`](05-text-matching.md#like-и-null)
  - [Advanced Notes](05-text-matching.md#advanced-notes)

### [Диапазоны, BETWEEN и границы](06-ranges.md)
- [BETWEEN и мышление диапазонами](06-ranges.md#between-и-мышление-диапазонами)
  - [Core Examples](06-ranges.md#core-examples)
  - [Где `BETWEEN` уместен](06-ranges.md#где-between-уместен)
  - [Перевернутые границы: `BETWEEN` их не сортирует](06-ranges.md#перевернутые-границы-between-их-не-сортирует)
  - [`NOT BETWEEN` и `NULL`](06-ranges.md#not-between-и-null)
  - [Где лучше писать явные границы](06-ranges.md#где-лучше-писать-явные-границы)
  - [Оговорка: граница из `date` зависит от часового пояса сессии](06-ranges.md#оговорка-граница-из-date-зависит-от-часового-пояса-сессии)
  - [Advanced Notes](06-ranges.md#advanced-notes)

### [ORDER BY, детерминизм и top-N](07-order-by-and-determinism.md)
- [Definitions](07-order-by-and-determinism.md#definitions)
- [ORDER BY и детерминизм](07-order-by-and-determinism.md#order-by-и-детерминизм)
  - [Детерминированный top-N](07-order-by-and-determinism.md#детерминированный-top-n)
  - [Порядок значений внутри типа](07-order-by-and-determinism.md#порядок-значений-внутри-типа)
  - [Куда попадает NULL при сортировке](07-order-by-and-determinism.md#куда-попадает-null-при-сортировке)
  - [Практическое правило: писать размещение `NULL` явно](07-order-by-and-determinism.md#практическое-правило-писать-размещение-null-явно)
  - [Advanced Notes](07-order-by-and-determinism.md#advanced-notes)

### [LIMIT, FETCH и OFFSET](08-limit-fetch-offset.md)
- [LIMIT, FETCH, OFFSET](08-limit-fetch-offset.md#limit-fetch-offset)
  - [Что важно понимать](08-limit-fetch-offset.md#что-важно-понимать)
  - [Advanced Notes](08-limit-fetch-offset.md#advanced-notes)

### [Дисциплина SQL-файла](09-sql-file-discipline.md)
- [Практическая дисциплина SQL-файла](09-sql-file-discipline.md#практическая-дисциплина-sql-файла)
  - [Самодостаточность](09-sql-file-discipline.md#самодостаточность)
  - [Почему это важно](09-sql-file-discipline.md#почему-это-важно)
  - [Инженерное замечание](09-sql-file-discipline.md#инженерное-замечание)

### [Контракт результата](10-result-contract.md)
- [Definitions](10-result-contract.md#definitions)
  - [Пример логической ошибки без нарушения синтаксиса](10-result-contract.md#пример-логической-ошибки-без-нарушения-синтаксиса)
  - [Практическое правило](10-result-contract.md#практическое-правило)

### [Скрытые ловушки и антипаттерны](11-pitfalls-and-antipatterns.md)
- [Hidden Pitfalls](11-pitfalls-and-antipatterns.md#hidden-pitfalls)
- [Counterexamples and Anti-Patterns](11-pitfalls-and-antipatterns.md#counterexamples-and-anti-patterns)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Что нужно уметь после урока](90-self-check.md#что-нужно-уметь-после-урока)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

## Справочные карточки
Сводки правил по темам урока — таблицы и однострочные правила без объяснений:
- [Форма запроса](../../../reference/query-shape.md) — порядок обработки, видимость alias, `CASE`
- [Предикаты и фильтрация](../../../reference/predicates.md) — приоритет `AND`/`OR`, диапазоны, `LIKE`
- [Семантика NULL](../../../reference/null-semantics.md) — трехзначная логика, отрицание, строгость выражений
- [Сортировка](../../../reference/ordering.md) — порядок по типам, размещение `NULL`, детерминизм, top-N
- [Сигнатуры ошибок](../../../reference/errors.md) — текст ошибки, причина, фикс
