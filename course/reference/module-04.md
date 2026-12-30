# 04. Агрегаты и группировка

[К карточкам](README.md) · [Модуль](../module-04/README.md)

## Урок 01

[Подсчёт строк и обработка NULL](../module-04/lesson-01-aggregate-input/lecture/01-null-input.md)

| Вызов | Что учитывается | Если учитывать нечего |
| --- | --- | --- |
| `count(*)` | Все строки | `0` |
| `count(x)` | Значения, отличные от SQL-`NULL`, включая `false` и `''` | `0` |
| `sum(x)`, `avg(x)`, `min(x)`, `max(x)` | Известные значения | `NULL` |
| `bool_and(x)`, `every(x)` | Истинны ли все известные значения | `NULL` |
| `bool_or(x)` | Есть ли хотя бы одно истинное значение | `NULL` |

- [Типы результатов](../module-04/lesson-01-aggregate-input/lecture/02-measures.md): `count`, `sum(integer)` → `bigint`; `sum(bigint)`, `avg(integer)` → `numeric`; `avg(real)` → `double precision`.
- [Округление](../module-04/lesson-01-aggregate-input/lecture/02-measures.md#на-каком-шаге-округлять): `sum(round(x,s))` округляет каждое слагаемое, `round(sum(x),s)` округляет сумму.

## Урок 02

- [Ключ группы](../module-04/lesson-02-group-by/lecture/01-keys.md): `GROUP BY a,b` создаёт одну группу для каждой встреченной пары. Два `NULL` в одной части ключа не разделяют группу, если остальные части совпадают.
- [Неоднозначное имя](../module-04/lesson-02-group-by/lecture/01-keys.md): `GROUP BY` предпочитает исходный столбец, `ORDER BY` — столбец результата.
- [Функциональная зависимость](../module-04/lesson-02-group-by/lecture/02-dependencies.md): полный первичный ключ с ограничением `NOT DEFERRABLE` в `GROUP BY` позволяет вывести другие поля той же базовой таблицы без агрегата.

## Урок 03

- [Условия отбора](../module-04/lesson-03-having/lecture/01-population.md): `WHERE` проверяет строки до группировки, `HAVING` проверяет группы. Оба оставляют только результат `true`. Псевдоним из `SELECT` в `HAVING` недоступен.
- [Общая группа](../module-04/lesson-03-having/lecture/02-one-group.md): без `GROUP BY` условие `HAVING` проверяет одну группу даже при отсутствии строк и агрегатов в `SELECT`.

## Урок 04

- [Разные значения](../module-04/lesson-04-filter-distinct/lecture/01-within-distinct.md): `count(DISTINCT x)` считает разные известные `x`; `count(DISTINCT (a,b))` считает разные пары, включая `(NULL,NULL)`.
- [Условие для одного агрегата](../module-04/lesson-04-filter-distinct/lecture/02-conditional.md): `FILTER (WHERE p)` учитывает только строки с истинным `p`. В `CASE WHEN p THEN x ELSE 0 END` прочие строки дают известный ноль.

## Урок 05

[Наборы группировки](../module-04/lesson-05-grouping-sets/lecture/01-levels.md) · [Биты GROUPING](../module-04/lesson-05-grouping-sets/lecture/02-masks.md)

| Набор | `GROUPING(a,b)` | `ROLLUP(a,b)` | `CUBE(a,b)` |
| --- | ---: | --- | --- |
| `(a,b)` | 0 | да | да |
| `(a)` | 1 | да | да |
| `(b)` | 2 | нет | да |
| `()` — общий итог | 3 | да | да |

Младший бит соответствует последнему аргументу. Единица означает, что выражение исключено из набора.

## Урок 06

- [Порядок элементов](../module-04/lesson-06-collections/lecture/01-ordered-input.md): `string_agg(x, разделитель ORDER BY ключи)` пропускает SQL-`NULL` в `x`; `array_agg(x ORDER BY ключи)` и `jsonb_agg(x ORDER BY ключи)` сохраняют позицию.
- [Повтор ключа](../module-04/lesson-06-collections/lecture/01-ordered-input.md#массив-или-объект-с-конкурирующими-ключами): `jsonb_object_agg` оставляет последнее значение, `jsonb_object_agg_unique` выдаёт ошибку.
- [Пустой список](../module-04/lesson-06-collections/lecture/02-empty-list.md): после `LEFT JOIN` проверяй наличие дочерней строки по её обязательному полю. Без строк `array_agg` и `jsonb_agg` дают SQL-`NULL`, пустой массив задаётся отдельно.
- [Объединение диапазонов](../module-04/lesson-06-collections/lecture/03-coverage.md): для `range_agg` по `int4range` одни `NULL` дают SQL-`NULL`, одни `empty` дают `'{}'::int4multirange`. [Операции с диапазонами](module-02.md#урок-06).

## Урок 07

- [Квантили](../module-04/lesson-07-statistics/lecture/01-quantiles.md): при `n > 0` и нумерации с 1 позиция `percentile_disc(p)` равна `max(1, ceil(p × n))`, у `percentile_cont(p)` она равна `1 + p × (n − 1)` с линейной интерполяцией. Порядок задаёт `WITHIN GROUP (ORDER BY ...)`.
- [Дисперсия и корреляция](../module-04/lesson-07-statistics/lecture/02-dispersion.md): для `var_pop` делитель равен `n`, для `var_samp` равен `n − 1`. При постоянной конечной координате `corr(y,x)` даёт `NULL`.
- [Знаменатель и полные пары](../module-04/lesson-07-statistics/lecture/02-dispersion.md#проверка-знаменателя-по-трем-строкам): `variance` = `var_samp`, `stddev` = `stddev_samp`. Число полных пар для корреляции и ковариации показывает `regr_count(y,x)`.
