# Урок 01.07. DISTINCT, DISTINCT ON и дубликаты в результате

> Лекция разбита по темам. Файлы можно читать подряд как урок или открывать точечно как справочник.
> Поиск по всему курсу — [`course/reference-index.md`](../../../reference-index.md).

## Порядок чтения

### [Ориентация в уроке](00-orientation.md)
- [Цель урока](00-orientation.md#цель-урока)
- [Ожидаемые результаты](00-orientation.md#ожидаемые-результаты)
- [In Scope](00-orientation.md#in-scope)
- [Adjacent Concepts](00-orientation.md#adjacent-concepts)
- [Explicitly Deferred](00-orientation.md#explicitly-deferred)

### [Дубликаты и проекция](01-duplicates-and-projection.md)
- [Definitions](01-duplicates-and-projection.md#definitions)
- [Logical Model](01-duplicates-and-projection.md#logical-model)
- [Ключ дедупликации: весь SELECT-список](01-duplicates-and-projection.md#ключ-дедупликации-весь-select-список)
- [Повтор той же колонки ключ не расширяет](01-duplicates-and-projection.md#повтор-той-же-колонки-ключ-не-расширяет)

### [DISTINCT](02-distinct.md)
- [Syntax and Forms](02-distinct.md#syntax-and-forms)
- [Core Examples](02-distinct.md#core-examples)
  - [DISTINCT на выражениях](02-distinct.md#distinct-на-выражениях)
- [DISTINCT и NULL](02-distinct.md#distinct-и-null)
- [ORDER BY при plain DISTINCT](02-distinct.md#order-by-при-plain-distinct)
- [DISTINCT не сортирует](02-distinct.md#distinct-не-сортирует)
- [DISTINCT и LIMIT](02-distinct.md#distinct-и-limit)
- [Advanced Notes](02-distinct.md#advanced-notes)
  - [Сравнение идет по равенству типа, а не по внешнему виду](02-distinct.md#сравнение-идет-по-равенству-типа-а-не-по-внешнему-виду)
  - [DISTINCT не является функцией](02-distinct.md#distinct-не-является-функцией)
  - [Что DISTINCT не возвращает](02-distinct.md#что-distinct-не-возвращает)

### [DISTINCT ON](03-distinct-on.md)
- [Definitions](03-distinct-on.md#definitions)
- [Syntax and Forms](03-distinct-on.md#syntax-and-forms)
- [Logical Model](03-distinct-on.md#logical-model)
- [Core Examples](03-distinct-on.md#core-examples)
  - [Последняя запись на каждый ключ](03-distinct-on.md#последняя-запись-на-каждый-ключ)
  - [Строка по правилу приоритета](03-distinct-on.md#строка-по-правилу-приоритета)
- [Правило левого префикса ORDER BY](03-distinct-on.md#правило-левого-префикса-order-by)
  - [Правило про выражения, а не про направление](03-distinct-on.md#правило-про-выражения-а-не-про-направление)
  - [Следствие: итоговая сортировка не свободна](03-distinct-on.md#следствие-итоговая-сортировка-не-свободна)
- [Tie-breaker и детерминизм](03-distinct-on.md#tie-breaker-и-детерминизм)
- [NULL в ORDER BY определяет состав ответа](03-distinct-on.md#null-в-order-by-определяет-состав-ответа)
- [Advanced Notes](03-distinct-on.md#advanced-notes)
  - [Ключ не обязан быть в SELECT-списке](03-distinct-on.md#ключ-не-обязан-быть-в-select-списке)
  - [DISTINCT ON без ORDER BY](03-distinct-on.md#distinct-on-без-order-by)
  - [Почему не LIMIT 1](03-distinct-on.md#почему-не-limit-1)
  - [Ключ может быть выражением](03-distinct-on.md#ключ-может-быть-выражением)
  - [Диалект](03-distinct-on.md#диалект)

### [IS DISTINCT FROM](04-is-distinct-from.md)
- [Definitions](04-is-distinct-from.md#definitions)
- [Связь с дедупликацией](04-is-distinct-from.md#связь-с-дедупликацией)
- [Отрицание, которое сохраняет NULL-группу](04-is-distinct-from.md#отрицание-которое-сохраняет-null-группу)
- [NOT IN со скрытым NULL](04-is-distinct-from.md#not-in-со-скрытым-null)

### [Когда это не тот инструмент](05-when-not-to-use.md)
- [Выбор конструкции](05-when-not-to-use.md#выбор-конструкции)
- [Counterexamples and Anti-Patterns](05-when-not-to-use.md#counterexamples-and-anti-patterns)
- [Hidden Pitfalls](05-when-not-to-use.md#hidden-pitfalls)

### [Самопроверка](90-self-check.md)
- [Expected Questions](90-self-check.md#expected-questions)
- [Anti-Gap Audit](90-self-check.md#anti-gap-audit)
- [Practice Transfer](90-self-check.md#practice-transfer)

### [Что читать дальше](91-further-reading.md)
- [Long Read](91-further-reading.md#long-read)
- [Sources](91-further-reading.md#sources)
- [Self-Study Prompts](91-further-reading.md#self-study-prompts)

## Справочные карточки
Сводки правил по темам урока — таблицы и однострочные правила без объяснений:
- [Дедупликация](../../../reference/deduplication.md) — `DISTINCT`, `DISTINCT ON`, выбор инструмента, tie-breaker
- [Семантика NULL](../../../reference/null-semantics.md) — `IS DISTINCT FROM`, `NULL` при дедупликации
- [Сортировка](../../../reference/ordering.md) — направление как правило приоритета, размещение `NULL`
- [Сигнатуры ошибок](../../../reference/errors.md) — текст ошибки, причина, фикс
