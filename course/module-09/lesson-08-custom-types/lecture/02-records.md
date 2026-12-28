# Тип строки и его ограничения

## Definitions

`CREATE TYPE ... AS (имя тип, …)` задает именованный набор полей. `ROW(...)` формирует значение, обычно псевдотипа `record` до уточнения. Даже у обычной таблицы автоматически есть тип строки. Порядок, число и типы полей важны при явном приведении. У отдельного составного типа объявление не задает первичного ключа, ссылок или `CHECK` самой таблицы.

## Core Examples

<!-- check:read -->
```sql
SELECT pg_typeof(c) AS row_type,(c).category_id,(c).category_name
FROM categories c WHERE c.category_id=1;
```

```text
categories │ 1 │ Electronics
```

```sql
BEGIN;
CREATE TYPE sandbox.measure AS (n numeric, unit text);
SELECT (m).n, (m).unit, m IS NULL, m IS NOT NULL, m IS DISTINCT FROM NULL
FROM (VALUES (ROW(3,'кг')::sandbox.measure),
             (ROW(3,NULL)::sandbox.measure),
             (ROW(NULL,NULL)::sandbox.measure),
             (NULL::sandbox.measure)) AS v(m);
ROLLBACK;
```

Внешний `NULL`, строка из одних пропусков и строка с одним пропущенным атрибутом различны. Обрати внимание на пару результатов `false,false`. Для проверки именно отсутствия всего составного значения используй `IS [NOT] DISTINCT FROM NULL`.

<!-- check:read -->
```sql
SELECT k, r IS NULL AS all_null, r IS NOT NULL AS all_known,
       r IS DISTINCT FROM NULL AS row_exists
FROM (VALUES (1,ROW(7,9)),(2,ROW(7,NULL::int)),
             (3,ROW(NULL::int,NULL::int))) v(k,r) ORDER BY k;
```

```text
1 │ f │ t │ t
2 │ f │ f │ t
3 │ t │ f │ t
```

## Hidden Pitfalls

Доменные проверки отдельных полей и домен над всем составным значением решают разные задачи. Если элемент — самостоятельный объект со ссылками, историей или независимым поиском, часто проще хранить его в собственной таблице.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-08) · [Документация](91-further-reading.md#sources)
