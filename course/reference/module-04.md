# 04. Агрегаты и группировка

[К карточкам](README.md) · [Модуль](../module-04/README.md)

## Урок 01

- [Логические агрегаты](../module-04/lesson-01-aggregate-input/lecture/01-null-input.md) — `every` = `bool_and`; и `bool_and`, и `bool_or` дают `NULL`, если нет ни одного известного аргумента.

- [Пустой вход и известные значения](../module-04/lesson-01-aggregate-input/lecture/01-null-input.md) — `count(*)` считает строки, `count(x)` — непустые аргументы. `sum`, `min`, `max`, `avg` при отсутствии известных значений дают `NULL`.
- [Единицы, тип результата и веса](../module-04/lesson-01-aggregate-input/lecture/02-measures.md) — В PostgreSQL `sum(integer)` возвращает `bigint`, `sum(bigint)` и `avg(integer)` — `numeric`, `count` — `bigint`.
- [Округление](../module-04/lesson-01-aggregate-input/lecture/02-measures.md#на-каком-шаге-округлять) — `sum(round(x,s))` округляет слагаемые; `round(sum(x),s)` округляет один итог.

## Урок 02

- [Эквивалентность строк и вычисляемые ключи](../module-04/lesson-02-group-by/lecture/01-keys.md) — `GROUP BY a,b` строит одну группу на встреченную комбинацию. Пропуски одного ключа группируются вместе.
- [Функциональная зависимость и детальность](../module-04/lesson-02-group-by/lecture/02-dependencies.md) — PostgreSQL разрешает другие поля базовой таблицы при группировке по ее полному неотложенному первичному ключу.

## Урок 03

- [Состав наблюдений и допуск группы](../module-04/lesson-03-having/lecture/01-population.md) — `WHERE` отбрасывает строки до группировки, `HAVING` отбрасывает группы. Оба оставляют только истину.
- [Общая группа и перестановка условий](../module-04/lesson-03-having/lecture/02-one-group.md) — `HAVING` без `GROUP BY` вводит общую группу даже без агрегата в проекции; результат содержит ноль или одну строку.

## Урок 04

- [Объект подсчета и повторы](../module-04/lesson-04-filter-distinct/lecture/01-within-distinct.md) — `count(DISTINCT x)` считает разные известные `x`. `count(DISTINCT (a,b))` считает различные составные значения.
- [Условный вход и нулевой вклад](../module-04/lesson-04-filter-distinct/lecture/02-conditional.md) — `FILTER (WHERE p)` подает агрегату только строки с `p IS TRUE`; остальные агрегаты той же группы получают собственные входы.

## Урок 05

- [Наборы ключей и пустая группировка](../module-04/lesson-05-grouping-sets/lecture/01-levels.md) — `ROLLUP(a,b)` раскрывается в `(a,b),(a),()`; `CUBE(a,b)` добавляет также `(b)`. `()` дает общий итог.
- [Маска уровня и реальные пропуски](../module-04/lesson-05-grouping-sets/lecture/02-masks.md) — В `GROUPING(a,b)` младший бит отвечает за `b`, единица означает исключение выражения из текущего набора.

## Урок 06

- [Ключи объекта](../module-04/lesson-06-collections/lecture/01-ordered-input.md#массив-или-объект-с-конкурирующими-ключами) — `jsonb_object_agg` оставляет последнее значение ключа; `jsonb_object_agg_unique` отклоняет повтор.

- [Порядок аргументов и разделители](../module-04/lesson-06-collections/lecture/01-ordered-input.md) — `string_agg(x, разделитель ORDER BY ключи)` пропускает `NULL` в `x`; `array_agg(x ORDER BY ключи)` сохраняет его.
- [Формат документа и пустой список](../module-04/lesson-06-collections/lecture/02-empty-list.md) — После `LEFT JOIN` фильтруй по факту наличия дочерней строки. Отсутствие входа дает `NULL`, типизированную пустую коллекцию нужно запросить явно.
- [Покрытие по группам](../module-04/lesson-06-collections/lecture/03-coverage.md) — Для `range_agg` по `int4range`: только `NULL` → SQL-`NULL`; только `empty` → `'{}'::int4multirange`. [Операции с диапазонами](module-02.md#урок-06).

## Урок 07

- [Знаменатель](../module-04/lesson-07-statistics/lecture/02-dispersion.md#проверка-знаменателя-по-трем-строкам) — `variance` = `var_samp`, `stddev` = `stddev_samp`, число полных пар — `regr_count(y,x)`.

- [Порядковые статистики и интерполяция](../module-04/lesson-07-statistics/lecture/01-quantiles.md) — `percentile_disc(p)` выбирает наблюдение, `percentile_cont(p)` допускает линейную интерполяцию. Оба используют `WITHIN GROUP (ORDER BY ...)`.
- [Разброс, ковариация и корреляция](../module-04/lesson-07-statistics/lecture/02-dispersion.md) — `stddev` — псевдоним `stddev_samp`. `corr(y,x)` работает по полным парам, `regr_count(y,x)` показывает их число.
