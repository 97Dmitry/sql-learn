# Урок 01.06. LIMIT, FETCH WITH TIES и страницы результата

Отчёт просит «тройку лидеров». Из пяти участников двое делят третье место. Определим, когда ответ содержит три строки, когда четыре и что произойдёт при переходе на следующую страницу.

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Сколько строк пропустить и сколько оставить](01-limit-fetch.md)
- [Definitions](01-limit-fetch.md#definitions)
- [Syntax and Forms](01-limit-fetch.md#syntax-and-forms)
- [Logical Model](01-limit-fetch.md#logical-model)
- [Core Examples](01-limit-fetch.md#core-examples)
- [Counterexamples and Anti-Patterns](01-limit-fetch.md#counterexamples-and-anti-patterns)
- [Advanced Notes](01-limit-fetch.md#advanced-notes)

### [Граница выборки и FETCH WITH TIES](02-with-ties.md)
- [Детерминированный top-N](02-with-ties.md#детерминированный-top-n)
- [Точная формулировка правила](02-with-ties.md#точная-формулировка-правила)
- [Advanced Note: tie-breaker уничтожает `WITH TIES`](02-with-ties.md#advanced-note-tie-breaker-уничтожает-with-ties)
- [Практическое правило](02-with-ties.md#практическое-правило)
- [Дополнительные свойства `WITH TIES`](02-with-ties.md#дополнительные-свойства-with-ties)
- [Hidden Pitfalls](02-with-ties.md#hidden-pitfalls)

### [Страницы и продолжение по ключу](03-pages.md)
- [Номер страницы и позиция в списке](03-pages.md#номер-страницы-и-позиция-в-списке)
- [Два чтения](03-pages.md#два-чтения)
- [Как продолжить после строки](03-pages.md#как-продолжить-после-строки)
- [Пределы гарантий](03-pages.md#пределы-гарантий)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

[Выжимка](../summary.md) · [Карта урока](../topics.md) · [Практика](../practices/practice-01.md) · [Модуль 01](../../README.md)
