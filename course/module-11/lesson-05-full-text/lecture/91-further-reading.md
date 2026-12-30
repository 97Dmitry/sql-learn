# Дополнительное чтение

## Стоп-слово на границе заголовка и текста

В описании операций с `tsvector` найди правило смещения позиций при `||`. Для заголовка `light and` и текста `sound` предскажи позицию `sound` в `english` двумя способами: при объединении готовых векторов и при разборе общего текста. Какая фраза позволит заметить разницу? Найди также ограничение на номер позиции и объясни, как оно влияет на поиск в конце длинного документа.

## Сравнение двух конфигураций

Подбери пять запросов, среди них фразу, слово в другой грамматической форме и запрос с отрицанием. До сравнения вручную отметь подходящие документы. Как подсчитать, сколько нужных документов исчезло после смены словаря и сколько лишних добавилось? Сравни время поиска отдельно от качества результатов.

## Источники

- [PostgreSQL 18 · Документы и лексемы](https://www.postgresql.org/docs/18/textsearch-intro.html)
- [PostgreSQL 18 · Разбор запроса и ранжирование](https://www.postgresql.org/docs/18/textsearch-controls.html)
- [PostgreSQL 18 · Хранение и индексация документов](https://www.postgresql.org/docs/18/textsearch-tables.html)
- [PostgreSQL 18 · Сравнение GIN и GiST](https://www.postgresql.org/docs/18/textsearch-indexes.html)
- [PostgreSQL 18 · Словари и стоп-слова](https://www.postgresql.org/docs/18/textsearch-dictionaries.html)
- [PostgreSQL 18 · Проверка разбора через ts_debug](https://www.postgresql.org/docs/18/textsearch-debugging.html)
- [PostgreSQL 18 · Функции и операторы поиска](https://www.postgresql.org/docs/18/functions-textsearch.html)
- [PostgreSQL 18 · Сходство строк и индексы pg_trgm](https://www.postgresql.org/docs/18/pgtrgm.html)

[К оглавлению](README.md)
