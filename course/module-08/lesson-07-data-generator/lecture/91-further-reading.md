# Диапазоны случайных чисел и статистика таблиц

В описании математических функций сравни типы и границы результатов `random()` и `random(min,max)`. Выясни, когда верхняя граница может попасть в результат.

Уточни, какие части таблицы учитывает каждая из трёх функций измерения размера. В описании `ANALYZE` прочитай, как выбираются наблюдения для гистограмм. Почему повторный сбор статистики большой таблицы может дать другую оценку при неизменных данных?

## Источники

- [PostgreSQL 18 · Функции, возвращающие наборы строк](https://www.postgresql.org/docs/18/functions-srf.html)
- [PostgreSQL 18 · Псевдослучайные числа и округление](https://www.postgresql.org/docs/18/functions-math.html)
- [PostgreSQL 18 · Измерение размеров таблиц и индексов](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · Сбор статистики для планировщика](https://www.postgresql.org/docs/18/sql-analyze.html)
- [PostgreSQL 18 · Метакоманды клиента psql](https://www.postgresql.org/docs/18/app-psql.html)
- [PostgreSQL 18 · Вставка строк и обработка конфликтов](https://www.postgresql.org/docs/18/sql-insert.html)
- PostgreSQL 18 · метаданные: [`pg_class`](https://www.postgresql.org/docs/18/catalog-pg-class.html), [`pg_inherits`](https://www.postgresql.org/docs/18/catalog-pg-inherits.html), [`pg_attribute`](https://www.postgresql.org/docs/18/catalog-pg-attribute.html), [`pg_constraint`](https://www.postgresql.org/docs/18/catalog-pg-constraint.html), [`pg_index`](https://www.postgresql.org/docs/18/catalog-pg-index.html).
- PostgreSQL 18 · [проверка ограничений при изменении таблицы](https://www.postgresql.org/docs/18/sql-altertable.html), [сравнение множеств и мультимножеств](https://www.postgresql.org/docs/18/sql-select.html).

## Проверка совместного распределения

У двух генераторов одинаковы частоты каждого статуса и каждого канала в отдельности. В одном наборе часть событий `ok` ошибочно относится к `app`. Какие ещё строки должны отличаться, чтобы частоты каналов остались прежними? Предложи проверку этой связи и отдельную проверку хронологии событий.

[К оглавлению](README.md)
