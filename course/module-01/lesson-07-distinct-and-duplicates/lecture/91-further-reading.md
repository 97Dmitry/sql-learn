# Что читать дальше

[← Оглавление лекции](README.md) · [← Самопроверка](90-self-check.md)

---

## Long Read
1. Раздел `SELECT` официальной документации: подпункты `DISTINCT Clause` и `ORDER BY Clause`, а не только общий synopsis.
2. Формулировка ограничения для plain `DISTINCT`: почему `ORDER BY` обязан ссылаться на `SELECT`-список.
3. Формулировка правила `DISTINCT ON`: «expressions must match initial ORDER BY expressions» — обрати внимание, что документация говорит о выражениях, а не о направлении.
4. Пометка `DISTINCT ON` как PostgreSQL extension и раздел `Compatibility` в конце страницы `SELECT`.
5. `Comparison Functions and Operators`: `IS DISTINCT FROM`, `IS NOT DISTINCT FROM` и их связь с трехзначной логикой.
6. `Row and Array Comparisons`: как `IN` и `NOT IN` ведут себя при `NULL` в списке. Обрати внимание, что тот же раздел описывает сравнение целых строк-кортежей, а не только скалярных значений, — в лекции этот случай не разбирался.
7. Чем `json` отличается от `jsonb` в части операторов сравнения. Вопрос кажется побочным, но он прямо связан с механикой дедупликации: `DISTINCT` предъявляет к типу требование, которое выполняется не для всякого типа.

## Sources
- PostgreSQL 18: [`SELECT`](https://www.postgresql.org/docs/18/sql-select.html), [порядок строк](https://www.postgresql.org/docs/18/queries-order.html).
- PostgreSQL 18: [недетерминированные правила сравнения текста](https://www.postgresql.org/docs/18/collation.html#COLLATION-NONDETERMINISTIC).
- PostgreSQL 18: [сравнения](https://www.postgresql.org/docs/18/functions-comparison.html), [сравнения составных строк и массивов](https://www.postgresql.org/docs/18/functions-comparisons.html), [предикаты над подзапросами](https://www.postgresql.org/docs/18/functions-subquery.html).

## Self-Study Prompts
1. Проверь по документации, что `DISTINCT ON` не входит в стандарт SQL, и найди, чем его предлагают заменять в переносимом коде.
2. Найди точную формулировку обоих ограничений `ORDER BY` — для `DISTINCT` и для `DISTINCT ON` — и сравни их между собой.
3. Выясни, какие планы выполнения PostgreSQL использует для `DISTINCT` (`HashAggregate` против `Sort` + `Unique`) и что заставляет его выбрать тот или иной.
4. Проверь на стенде, что `DISTINCT` сравнивает по `IS NOT DISTINCT FROM`: собери пример из нескольких `NULL` и убедись, что остается одна строка.
5. Сравни между собой три постановки — «уникальный список значений», «одна строка на группу», «агрегированный отчет» — и сформулируй, по какому признаку ты будешь их различать в тексте задачи.
6. Разберись, как `DISTINCT ON` ведет себя вместе с `LIMIT`: что именно ограничивается — группы или исходные строки.

---

[← Оглавление лекции](README.md) · [← Самопроверка](90-self-check.md)
