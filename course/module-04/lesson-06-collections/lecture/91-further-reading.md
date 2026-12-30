# Пропуски в массивах JSON

В таблице General-Purpose Aggregate Functions сравни `jsonb_agg`, `jsonb_agg_strict` и `json_arrayagg` с `ABSENT ON NULL`. Проверь три случая отдельно: нет ни одной строки, в единственной строке SQL-`NULL`, в единственной строке значение JSON `null`. Для каждого результата укажи, получен ли SQL-`NULL` или массив. Если это массив, сколько в нём элементов?

## Какие изменения можно обнаружить по агрегату

Поменяй порядок двух событий с одинаковой ценой. Сравни массивы цен и массивы идентификаторов. Когда совпадение множеств значений ещё не означает равенства массивов?

Для участков `[1,3)`, `[3,5)` и `[5,7)` сравни два изменения: повтор второго сообщения и удаление второго сообщения из исходной тройки. Как изменятся число строк и результат `range_agg`? Почему для обнаружения разрыва недостаточно `range_merge`?

## Источники

- [PostgreSQL 18: Типы диапазонов и мультидиапазонов](https://www.postgresql.org/docs/18/rangetypes.html)
- [PostgreSQL 18: Включение диапазонов и range_merge](https://www.postgresql.org/docs/18/functions-range.html)
- [PostgreSQL 18: Агрегатные функции и типы результатов](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [PostgreSQL 18: Агрегатные выражения и порядок вычисления](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18: Создание и обработка JSON](https://www.postgresql.org/docs/18/functions-json.html)
- [PostgreSQL 18: Размеры и сравнение массивов](https://www.postgresql.org/docs/18/functions-array.html)

[К оглавлению](README.md)
