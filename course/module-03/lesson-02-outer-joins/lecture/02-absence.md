# Признак отсутствия и сверка двух списков

## Definitions

Антисоединение оставляет левую строку, если подходящих партнеров нет. Это проверка отсутствия относительно всего `ON`. Значение `p.paid_at IS NULL` встречается и у существующих попыток. Удобный свидетель присутствия — первичный ключ правой таблицы.

## Core Examples

<!-- check:read -->
```sql
SELECT o.order_id
FROM orders AS o LEFT JOIN payments AS p ON p.order_id = o.order_id
WHERE p.payment_id IS NULL
ORDER BY o.order_id;
```

```text
7
12
17
20
21
30
```

<!-- check:read -->
```sql
SELECT COALESCE(a.code,b.code) AS code, a.id AS stock_id, b.id AS audit_id,
       CASE WHEN a.id IS NULL THEN 'audit only'
            WHEN b.id IS NULL THEN 'stock only' ELSE 'both' END AS side
FROM (VALUES (1,'x'),(2,'x'),(3,'y'),(4,NULL)) AS a(id,code)
FULL JOIN (VALUES (5,'x'),(6,'z'),(7,NULL)) AS b(id,code)
  ON a.code = b.code
ORDER BY code NULLS LAST, a.id NULLS LAST, b.id;
```

```text
x │ 1 │ 5 │ both
x │ 2 │ 5 │ both
y │ 3 │ ∅ │ stock only
z │ ∅ │ 6 │ audit only
∅ │ 4 │ ∅ │ stock only
∅ │ ∅ │ 7 │ audit only
```

## Hidden Pitfalls

Два неизвестных кода не совпали. Слитый `code` не позволяет распознать сторону; для этого сохранены два идентификатора. `FULL JOIN` не сопоставляет дубликаты по очереди. В PostgreSQL для полного соединения нужен поддерживаемый план: чистое `a.x < b.x` без пригодного для hash/merge условия может закончиться ошибкой `FULL JOIN is only supported with merge-joinable or hash-joinable join conditions`.

Не проверяй всю составную строку через `p IS NOT NULL` как синоним существования: для строки со смесью пустых и непустых полей оба теста `IS NULL` и `IS NOT NULL` ложны.

<!-- check:read -->
```sql
SELECT ROW(1,NULL::int) IS NULL AS all_missing,
       ROW(1,NULL::int) IS NOT NULL AS all_present;
```

```text
f │ f
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-03.md#урок-02) · [Документация](91-further-reading.md#sources)
