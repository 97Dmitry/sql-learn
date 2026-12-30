# 03. Соединения таблиц

[К карточкам](README.md) · [Модуль](../module-03/README.md)

## Урок 01

- [Декартово произведение: CROSS JOIN](../module-03/lesson-01-join-model/lecture/01-cross.md) — `m × n` строк для таблиц из `m` и `n` строк, включая повторы.
- [Внутреннее соединение: условия ON и WHERE](../module-03/lesson-01-join-model/lecture/02-inner.md) — `JOIN` без указания вида означает `INNER JOIN`; при `FALSE` и `NULL` в `ON` пара не образуется.

## Урок 02

- [Внешние соединения: как ON и WHERE влияют на результат](../module-03/lesson-02-outer-joins/lecture/01-preservation.md) — `LEFT` сохраняет левую сторону, `RIGHT` правую, `FULL` обе. Для одной левой строки с `n` совпадениями `LEFT JOIN` даёт `max(1, n)` строк до `WHERE`.
- [Поиск строк без совпадений и полное соединение](../module-03/lesson-02-outer-joins/lecture/02-absence.md) — `LEFT JOIN … WHERE b.id IS NULL` находит строки без совпадений, если `b.id` при совпадении не бывает `NULL`.

## Урок 03

- [Число строк при соединении по ключу](../module-03/lesson-03-cardinality/lecture/01-multiplicity.md) — для `L` и `R` строк с одним известным значением ключа при соединении только по его равенству `INNER` даёт `L × R`, `LEFT` — `L × max(1, R)`, `FULL` — `L × R` при совпадениях и `L + R` без них.
- [Как JOIN влияет на сумму](../module-03/lesson-03-cardinality/lecture/02-double-count.md) — `sum(DISTINCT amount)` учитывает каждое известное значение `amount` один раз независимо от числа платежей на эту сумму.

## Урок 04

- [Соединение по периоду действия](../module-03/lesson-04-temporal-join/lecture/01-intervals.md) — `[lo, hi)` включает `lo` и исключает `hi`; `tstzrange(lo, NULL, '[)')` не ограничен сверху.
- [Выбор последней версии на момент события](../module-03/lesson-04-temporal-join/lecture/02-as-of.md) — при `valid_from <= t` нужна наибольшая дата начала; при равных датах применяй заданное правило выбора между версиями.

## Урок 05

- [Самосоединение: поиск родителя и дочерних категорий](../module-03/lesson-05-self-join/lecture/01-hierarchy.md) — каждый переход по `parent_category_id` поднимает на один уровень при отсутствии циклов.
- [Пары разных строк без повторов](../module-03/lesson-05-self-join/lecture/02-pairs.md) — из `n` строк получается `n(n − 1)` упорядоченных пар разных строк или `n(n − 1) / 2` пар без учёта порядка.

## Урок 06

- [Общие столбцы в JOIN USING](../module-03/lesson-06-join-syntax/lecture/01-using.md) — `USING (x, y)` задаёт `a.x = b.x AND a.y = b.y`; псевдоним после списка обозначает только `x` и `y`.
- [Естественное соединение NATURAL JOIN](../module-03/lesson-06-join-syntax/lecture/02-natural.md) — `NATURAL JOIN` сравнивает все одноимённые столбцы; если их нет, получаются все пары.
- [Скобки и область видимости имён в FROM](../module-03/lesson-06-join-syntax/lecture/03-scope.md) — `JOIN` имеет приоритет перед запятой; без скобок явные соединения группируются слева направо.
