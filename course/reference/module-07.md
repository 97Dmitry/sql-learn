# 07. Оконные функции

[К карточкам](README.md) · [Модуль](../module-07/README.md)

## Урок 01

- [Оконные агрегаты и PARTITION BY](../module-07/lesson-01-window-model/lecture/01-partitions.md) — `OVER ()` объединяет все строки в один раздел; `PARTITION BY` выделяет разделы по значениям выражений.
- [Фильтрация до и после оконной функции](../module-07/lesson-01-window-model/lecture/02-scope.md) — Оконный вызов допустим в списке `SELECT` и в `ORDER BY` результата. Отбор по нему требует внешнего запроса.

## Урок 02

- [Нумерация строк и ранги при равенстве значений](../module-07/lesson-02-ranking/lecture/01-peers.md) — `row_number()` — позиция; `rank()` — первая позиция группы равных; `dense_rank()` — номер группы. Тип всех трёх — `bigint`.
- [Относительный ранг, накопленная доля и разбиение на группы](../module-07/lesson-02-ranking/lecture/02-distribution.md) — Для группы на позициях `a…b` из `N`: `percent_rank() = (a−1)/(N−1)` при `N>1`, иначе 0; `cume_dist() = b/N`. Обе функции возвращают `double precision`. `ntile(k)` возвращает `integer`.

## Урок 03

- [Границы рамки в ROWS, RANGE и GROUPS](../module-07/lesson-03-frames/lecture/01-units.md) — `ROWS` отсчитывает строки, `GROUPS` — группы равных, `RANGE` со смещением — расстояние по одному ключу. По умолчанию действует `RANGE UNBOUNDED PRECEDING`.
- [Список с начала истории](../module-07/lesson-03-frames/lecture/01-units.md#список-с-начала-истории) — `array_agg(x) OVER (ORDER BY … ROWS UNBOUNDED PRECEDING)` сохраняет `NULL`. Сортировка внутри аргументов оконного агрегата в PostgreSQL 18 вызывает `0A000`.
- [Исключение строк из рамки](../module-07/lesson-03-frames/lecture/02-exclusions.md) — `EXCLUDE CURRENT ROW` убирает текущую строку, `GROUP` — всю её группу, `TIES` — остальных равных, `NO OTHERS` ничего не исключает.

## Урок 04

- [Предыдущая и следующая строки: lag и lead](../module-07/lesson-04-navigation/lecture/01-offsets.md) — `lag` и `lead` смещаются внутри раздела независимо от рамки. Смещение по умолчанию 1, замена при выходе за границы — `NULL`.
- [Из версий в периоды действия](../module-07/lesson-04-navigation/lecture/01-offsets.md#из-версий-в-периоды-действия) — В `daterange(since, next_since, '[)')` начало включено, конец исключён. `NULL` вместо конца снимает верхнюю границу.
- [Первая, последняя и n-я строки рамки](../module-07/lesson-04-navigation/lecture/02-endpoints.md) — `first_value`, `last_value`, `nth_value` читают рамку после исключений. Нумерация `nth_value` начинается с 1.

## Урок 05

- [Сумма с начала раздела и доля в общей сумме](../module-07/lesson-05-rolling-totals/lecture/01-running.md) — `ROWS UNBOUNDED PRECEDING` включает позиции с начала раздела до текущей. `sum(x) OVER (PARTITION BY k)` даёт постоянный итог по `k`.
- [Скользящее среднее по записям и календарным дням](../module-07/lesson-05-rolling-totals/lecture/02-calendar.md) — `avg(x)` делит сумму на число известных `x`. `RANGE` ограничивает существующие строки и не добавляет даты.

## Урок 06

- [Объявление и копирование окон](../module-07/lesson-06-named-windows/lecture/01-definitions.md) — `OVER w` использует окно напрямую. `OVER (w …)` копирует окно без явной рамки. Добавить `PARTITION BY` или заменить заданный `ORDER BY` нельзя.
- [Оконные функции при группировке, устранении повторов и ограничении результата](../module-07/lesson-06-named-windows/lecture/02-levels.md) — Окна вычисляются после `HAVING`, до `DISTINCT` и `LIMIT`. Вложенные оконные вызовы на одном уровне запрещены.

## Урок 07

- [Выбор одной версии и отбор по рангу](../module-07/lesson-07-event-patterns/lecture/01-winners.md) — `DISTINCT ON` оставляет первую строку группы по `ORDER BY`. Ограничение по позиции может разделить равных, по рангу — сохраняет группу равных целиком.
- [Серии последовательных дат](../module-07/lesson-07-event-patterns/lecture/02-islands.md) — У соседних уникальных дат одного пользователя разность даты и порядкового номера в днях постоянна.
- [Разбиение событий на сессии](../module-07/lesson-07-event-patterns/lecture/03-sessions.md) — Номер сессии показывает, сколько сессий пользователя началось к текущему событию включительно.
