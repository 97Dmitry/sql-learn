# Общие имена и контракт выдачи

## Definitions

`ON` описывает предикат; в результате соединения остаются обе исходные колонки. `USING` требует одноименных столбцов с допустимым сравнением; выход начинается с общих полей в порядке списка, затем идут оставшиеся левые и правые. Это определяет раскрытие `*`, но не обязывает выбирать все эти поля.

## Syntax and Forms

`a FULL JOIN b USING (k)`. Общий ключ представляет найденное значение с доступной стороны; при несопоставленных пропусках общий ключ остается пустым. При разных типах PostgreSQL ищет общий тип результата. Для аудита доступны и `a.k`, и `b.k`, пока имена источников видимы.

## Core Examples

<!-- check:read -->
```sql
SELECT k, a.k AS lk, b.k AS rk, a.tag, b.tag
FROM (VALUES (1,'l'),(2,'ll')) AS a(k,tag)
FULL JOIN (VALUES (2,'rr'),(3,'r')) AS b(k,tag) USING (k)
ORDER BY k;
```

```text
1 │ 1 │ ∅ │ l │ ∅
2 │ 2 │ 2 │ ll │ rr
3 │ ∅ │ 3 │ ∅ │ r
```

<!-- check:read -->
```sql
SELECT common.order_id, o.order_number, p.payment_id
FROM orders AS o JOIN payments AS p USING (order_id) AS common
WHERE common.order_id IN (11,15)
ORDER BY common.order_id, p.payment_id;
```

```text
11 │ ORD-2024-0011 │ 10
11 │ ORD-2024-0011 │ 11
15 │ ORD-2024-0015 │ 14
15 │ ORD-2024-0015 │ 15
```

## Advanced Notes

В PostgreSQL `USING (...) AS common` именует только общие столбцы и не скрывает `o` и `p`. Список новых имен после `common` недопустим. Напротив, `(orders AS o JOIN payments AS p USING (order_id)) AS j` скрывает `o` и `p` во внешней области. Только имена на выходе `j` остаются доступны; два `tag` нужно развести до неоднозначной ссылки.

[Оглавление](README.md) · [Правила урока](../../../reference/module-03.md#урок-06) · [Документация](91-further-reading.md#sources)
