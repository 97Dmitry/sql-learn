# Дальнейшее чтение

## Когда подготовленный запрос планируется заново

В описании `PREPARE` найди последствия изменения структуры таблицы, обновления статистики и смены `search_path`. Сопоставь их с правилами применения частичного индекса. Когда становится известен тип параметра и когда планировщику доступно его значение?

## Ошибки, которые скрывает подсчёт строк

Составь пример, где `UNION` удаляет нужные повторы, а объединение всех строк двух независимых выборок через `UNION ALL` добавляет лишние. Затем измени одну из выборок так, чтобы потери и добавления компенсировались по числу строк. Какие именно экземпляры различаются в результатах?

## Источники

- [PostgreSQL 18 · Объединение, пересечение и разность](https://www.postgresql.org/docs/18/queries-union.html)
- [PostgreSQL 18 · Операторы и предикаты сравнения](https://www.postgresql.org/docs/18/functions-comparison.html)
- [PostgreSQL 18 · Индексы на выражениях](https://www.postgresql.org/docs/18/indexes-expressional.html)
- [PostgreSQL 18 · Частичные индексы](https://www.postgresql.org/docs/18/indexes-partial.html)
- [PostgreSQL 18 · Подготовленные запросы и выбор плана](https://www.postgresql.org/docs/18/sql-prepare.html)
- [PostgreSQL 18 · Параметры команды `EXPLAIN`](https://www.postgresql.org/docs/18/sql-explain.html)
- [PostgreSQL 18 · Статистика планировщика](https://www.postgresql.org/docs/18/planner-stats.html)

[К оглавлению](README.md)
