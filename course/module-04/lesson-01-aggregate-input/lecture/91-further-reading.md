# Дальнейшее чтение

## Long Read

В таблице General-Purpose Aggregate Functions сопоставь возвращаемые типы `sum` и `avg`. По свойству Partial Mode выясни, почему разные планы способны менять последние разряды сумм с плавающей точкой.

## Sources

- [PostgreSQL 18 · точные и приближённые числа](https://www.postgresql.org/docs/18/datatype-numeric.html)

- [PostgreSQL 18 · `functions-aggregate`](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [PostgreSQL 18 · `sql-expressions`](https://www.postgresql.org/docs/18/sql-expressions.html)
- [PostgreSQL 18 · `tutorial-agg`](https://www.postgresql.org/docs/18/tutorial-agg.html)
- [PostgreSQL 18 · `functions-conditional`](https://www.postgresql.org/docs/18/functions-conditional.html)

## Self-Study Prompts

Построй пример, где результат `avg(price)-avg(cost)` отрицателен, а средняя известная маржа положительна. Объясни причину на уровне строк.

[К оглавлению](README.md)
