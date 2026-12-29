# 05. Подзапросы и операции над множествами

[К карточкам](README.md) · [Модуль](../module-05/README.md)

## Урок 01

- [Число строк и столбцов скалярного подзапроса](../module-05/lesson-01-scalar-subqueries/lecture/01-contract.md): один столбец, ноль строк → `NULL`, одна → значение, больше одной при вычислении → `21000` (`cardinality_violation`).
- [Корреляция и выбор одной строки](../module-05/lesson-01-scalar-subqueries/lecture/02-correlation.md): поиск по полному первичному ключу даёт не более одной строки; `ORDER BY … LIMIT 1` выбирает одну из найденных, если они есть.

## Урок 02

- [Сравнение с некоторыми и со всеми строками](../module-05/lesson-02-quantified/lecture/01-three-values.md): `IN` равносильно `= ANY`, `NOT IN` равносильно `<> ALL`. Для пустого подзапроса `ANY` → `false`, `ALL` → `true`, даже при `NULL` слева.
- [NULL в NOT IN и сравнение строк по нескольким полям](../module-05/lesson-02-quantified/lecture/02-membership.md): при обычном скалярном равенстве и наличии `NULL` справа `NOT IN` даёт `false` при совпадении и `NULL` во всех остальных случаях.

## Урок 03

- [Полусоединение и антисоединение](../module-05/lesson-03-exists/lecture/01-witnesses.md): `EXISTS` → `true` при наличии хотя бы одной строки, даже с `NULL`. `NOT EXISTS` → `true` только при отсутствии строк.
- [Условие «для всех» и пустые группы](../module-05/lesson-03-exists/lecture/02-universality.md): если каждая строка обязана удовлетворять `p`, исключи группы со строкой, для которой `p IS NOT TRUE`. Наличие хотя бы одной строки проверяется отдельно.

## Урок 04

- [Столбцы производной таблицы и область видимости имён](../module-05/lesson-04-derived-tables/lecture/01-namespace.md): в `FROM (SELECT …) AS q` снаружи видны выходные столбцы `q`. Начиная с PostgreSQL 16, имя подзапроса можно опустить.
- [Подсчёт позиций и платежей без повторов](../module-05/lesson-04-derived-tables/lecture/02-independent.md): две таблицы, в каждой из которых не более одной строки на `order_id`, при соединении по этому ключу дадут не более одной пары на заказ.
- [Выбор версии события и порядок элементов массива](../module-05/lesson-04-derived-tables/lecture/03-revisions.md): условие внутри запроса с `DISTINCT ON` ограничивает выбор версий. Внешнее условие проверяет уже выбранную версию.

## Урок 05

- [Ссылки в LATERAL и число строк после соединения](../module-05/lesson-05-lateral/lecture/01-scope.md): если справа нет строк, `CROSS JOIN LATERAL` исключает левую строку, а `LEFT JOIN LATERAL … ON true` выводит её один раз с `NULL` справа.
- [Ограничение числа строк и фильтрация до и после LIMIT](../module-05/lesson-05-lateral/lecture/02-selection.md): `WHERE` внутри подзапроса отбирает строки до `LIMIT`; внешнее `ON` проверяет отобранные строки без повторного поиска.

## Урок 06

- [Число повторений строки в UNION, INTERSECT и EXCEPT](../module-05/lesson-06-set-operations/lecture/01-counts.md): для `m` копий слева и `n` справа `UNION ALL` даёт `m+n`, `INTERSECT ALL` — `min(m,n)`, `EXCEPT ALL` — `max(m−n,0)`. Два `NULL` в одной позиции считаются совпадением.
- [Порядок операций, типы столбцов и сортировка](../module-05/lesson-06-set-operations/lecture/02-precedence.md): столбцы сопоставляются по позиции. `INTERSECT` имеет приоритет над `UNION` и `EXCEPT`, которые без скобок выполняются слева направо.

## Урок 07

- [Когда IN, EXISTS, JOIN и LATERAL дают одинаковые строки](../module-05/lesson-07-equivalence/lecture/01-contracts.md): при `k` совпадениях одна строка слева даёт `k` пар в `INNER JOIN` и не более одной строки в полусоединении: одну при `k > 0`, иначе ноль.
- [Сверка результатов с помощью EXCEPT ALL](../module-05/lesson-07-equivalence/lecture/02-verification.md): два конечных результата в согласованных типах равны как мультимножества тогда и только тогда, когда пусты обе разности `EXCEPT ALL`.
