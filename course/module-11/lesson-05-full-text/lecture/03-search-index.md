# Как искать кандидатов

```sql
BEGIN;
CREATE TABLE sandbox.notes (id int PRIMARY KEY, body text);
INSERT INTO sandbox.notes VALUES (1,'running lamps'),(2,'lamp'),(3,NULL);
CREATE INDEX notes_words ON sandbox.notes USING gin
 (to_tsvector('english',coalesce(body,'')));
EXPLAIN (COSTS OFF) SELECT id FROM sandbox.notes
WHERE to_tsvector('english',coalesce(body,'')) @@ plainto_tsquery('english','lamps');
ROLLBACK;
```

Конфигурация по умолчанию может меняться. Согласуй язык и само выражение в запросе и определении. Альтернатива — хранимый вычисляемый `tsvector` (`GENERATED ALWAYS AS (...) STORED`) с индексом. При изменении словарей спланируй пересчет сохраненных значений и перестроение зависящего от них поискового слоя; одна смена конфигурации уже записанные лексемы не меняет.

## Advanced Notes

GIN для `tsvector` хранит лексемы без весов и позиций. Для весовых и фразовых ограничений нужны дополнительные проверки. GiST с сигнатурой допускает ложных кандидатов. Сортировка по релевантности для произвольного запроса — отдельная работа; наличие индекса не избавляет от ранжирования большого числа документов.

`pg_trgm` сравнивает наборы трехсимвольных фрагментов с правилами разбиения на слова и дополнения их границ. Примеры контракта при установленном расширении: `similarity(name,$1)` дает меру, `%` проверяет порог, `ORDER BY name <-> $1` использует расстояние с возможностью упорядоченного доступа GiST. Для `LIKE '%lamp%'` доступны `gin_trgm_ops` и `gist_trgm_ops`; в шаблоне `%ab%` может не быть ни одной извлекаемой триграммы. Условие `LIKE` от этого не превращается в «похоже».

```sql
SELECT extname,extversion FROM pg_extension WHERE extname='pg_trgm';
```

Пустая выдача означает отсутствие установленного расширения в этой базе; выполняй только часть на встроенных средствах. Для проекта достаточно разобрать `CREATE INDEX notes_trgm ON sandbox.notes USING gin (body gin_trgm_ops);` при условии доступности класса в доверенной схеме.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-05) · [Документация](91-further-reading.md#sources)
