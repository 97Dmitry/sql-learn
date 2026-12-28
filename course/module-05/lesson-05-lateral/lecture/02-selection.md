# Чей предел и чьи ничьи

## Definitions

Локальная квота — максимум N на одну входную строку. При точной квоте полный порядок обязан разрешить ничьи. При квоте с расширением важен порядок, определяющий равенство для границы, а стабильный порядок показа можно задать отдельно.

## Core Examples

<!-- check:read -->
```sql
SELECT a.id, r.seq, r.score
FROM (VALUES ('a'), ('b')) AS a(id)
LEFT JOIN LATERAL (
  SELECT v.seq, v.score
  FROM (VALUES ('a',1,9),('a',2,9),('a',3,8)) AS v(id,seq,score)
  WHERE v.id=a.id
  ORDER BY v.score DESC FETCH FIRST 1 ROW WITH TIES
) AS r ON true ORDER BY a.id, r.seq;
```

```text
a │ 1 │ 9
a │ 2 │ 9
b │ ∅ │ ∅
```

<!-- check:read -->
```sql
SELECT t.id, inside.seq AS last_valid, outside.seq AS valid_if_last
FROM (VALUES (1),(2)) AS t(id)
LEFT JOIN LATERAL (
  SELECT v.seq FROM (VALUES (1,1,true),(1,2,false)) AS v(id,seq,ok)
  WHERE v.id=t.id AND v.ok ORDER BY seq DESC LIMIT 1
) AS inside ON true
LEFT JOIN LATERAL (
  SELECT v.seq, v.ok FROM (VALUES (1,1,true),(1,2,false)) AS v(id,seq,ok)
  WHERE v.id=t.id ORDER BY seq DESC LIMIT 1
) AS outside ON outside.ok ORDER BY t.id;
```

```text
1 │ 1 │ ∅
2 │ ∅ │ ∅
```

Во втором опыте первая история заканчивается отказом. Подзапрос слева отыщет более ранний успех, справа последний кандидат отклонен. Если проверять `ok` во внешнем `WHERE`, можно потерять всю строку родителя.

## Advanced Notes

Запрос цены «на момент» использует тот же принцип: граница отсечения зависит от конкретного события, затем сортировка от самой новой допустимой версии. На больших данных проверь, насколько селективен левый вход и есть ли доступ по ключу и порядку. Повторный просмотр всей истории при многочисленных родителях может быть дорог.

## Hidden Pitfalls

Финальный `LIMIT` ограничивает всю выдачу, внутренний порядок не упорядочивает внешний результат. При `DESC` необработанный пропуск поднимется раньше известных дат; уточни, имеет ли право недатированная запись участвовать. `NULLS LAST` оставляет ее запасным кандидатом.

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-05) · [Документация](91-further-reading.md#sources)
