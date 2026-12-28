# Из чего сложился размер

## Definitions

Версия должна уместиться на одной странице. У типов переменной длины механизм TOAST позволяет сжимать и выносить большие значения из основной строки в порции во вспомогательной таблице. Небольшой указатель остается в heap. Решение зависит от ширины **всей версии**, доступных стратегий столбцов и сжимаемости. Обычный порог при блоке 8 КиБ — около 2 КиБ, это не лимит одного текстового столбца.

```sql
SELECT c.relname, c.reltoastrelid <> 0 AS has_toast_table,
       pg_relation_size(c.oid) AS main_bytes,
       pg_table_size(c.oid) AS table_bytes,
       pg_indexes_size(c.oid) AS index_bytes,
       pg_total_relation_size(c.oid) AS all_bytes
FROM pg_class c WHERE c.oid='sandbox.events'::regclass;
```

`pg_table_size` учитывает также дополнительные файлы (в частности FSM со сведениями о свободном месте и VM с битами видимости), TOAST со своим индексом, исключая обычные индексы самой таблицы. Наличие вспомогательной таблицы не доказывает вынос конкретной строки. Для стабильного сравнения измеряй без параллельных изменений. Для секционированной таблицы потребуется отдельный учет потомков.

## Core Examples

<!-- check:read -->
```sql
SELECT pg_relation_size('academy.products') > 0 AS nonempty_heap,
       pg_total_relation_size('academy.products') =
       pg_table_size('academy.products') + pg_indexes_size('academy.products') AS reconciles;
```

```text
t │ t
```

## Advanced Notes

`length(text)` считает символы, `octet_length` — байты строки, `pg_column_size` — размер представления значения с учетом сжатия при обращении к столбцу. Последняя величина не включает все затраты на заголовки, указатели элементов, выравнивание и свободное место. Выражение, построенное на лету, может иметь другое представление, чем сохраненный столбец.

<!-- check:read -->
```sql
SELECT length(v), octet_length(v), pg_column_size(v) > octet_length(v) AS with_header
FROM (VALUES (repeat('я',3000))) t(v);
```

```text
3000 │ 6000 │ t
```

Стратегия `PLAIN` исключает сжатие и вынос, `EXTENDED` допускает оба, `EXTERNAL` — вынос без сжатия, `MAIN` предпочитает оставить данные в основной строке. При чтении ключей серверу обычно не приходится собирать неиспользуемое вынесенное тело. При запросе содержимого цена сборки может стать существенной.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-01) · [Документация](91-further-reading.md#sources)
