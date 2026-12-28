# Дальнейшее чтение

## Long Read

Сравни в General-Purpose Aggregate Functions варианты `jsonb_agg`, `jsonb_agg_strict`, `json_arrayagg` с `ABSENT ON NULL`. Проверь отдельно фактический пустой вход и вход из одних пропусков.

## Sources

- [PostgreSQL 18 · Диапазоны и мультидиапазоны](https://www.postgresql.org/docs/18/rangetypes.html)
- [PostgreSQL 18 · Включение и `range_merge`](https://www.postgresql.org/docs/18/functions-range.html)

- [PostgreSQL 18 · `functions-aggregate`](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [PostgreSQL 18 · `sql-expressions`](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18 · `functions-json`](https://www.postgresql.org/docs/18/functions-json.html)
- [PostgreSQL 18 · `functions-array`](https://www.postgresql.org/docs/18/functions-array.html)

## Self-Study Prompts

Построй пример, где повтор сообщения меняет число входных строк, а удаление единственного соседнего интервала разрывает покрытие. Какие из этих изменений видно в `range_agg`?

Выясни на собственном примере, изменит ли сортировка по внешнему идентификатору порядок одинаковых цен. Сопоставь равенство массивов и равенство множеств.

[К оглавлению](README.md)
