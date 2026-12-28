# Симметрия и устойчивый порядок

## Logical Model

Среди `n` соседей при связи каждого с каждым получится `n²` пар. Исключение себя дает `n(n−1)`. Для симметричной связи ровно половина этих пар ориентирована от меньшего ключа к большему: в одной из двух ориентаций истинно `a.id < b.id`.

## Core Examples

<!-- check:read -->
```sql
SELECT a.parent_category_id, a.category_id AS first_id, b.category_id AS second_id
FROM categories AS a JOIN categories AS b
  ON a.parent_category_id = b.parent_category_id
 AND a.category_id < b.category_id
ORDER BY a.parent_category_id, first_id, second_id;
```

```text
1 │ 2 │ 3
1 │ 2 │ 7
1 │ 2 │ 11
1 │ 3 │ 7
1 │ 3 │ 11
1 │ 7 │ 11
```

Здесь корни не образуют общего семейства. Если бизнес считает их соседями на верхнем уровне, измени семантику сравнения родителей. Условие `a.category_name < b.category_name` может отбрасывать пары тезок; `<>` по ключу оставит обе ориентации.

<!-- check:read -->
```sql
SELECT a.id, b.id
FROM (VALUES (1,2),(2,2),(3,2)) AS a(id,rank_no)
JOIN (VALUES (1,2),(2,2),(3,2)) AS b(id,rank_no)
  ON (a.rank_no,a.id) < (b.rank_no,b.id)
ORDER BY a.id,b.id;
```

```text
1 │ 2
1 │ 3
2 │ 3
```

## Hidden Pitfalls

В этой модели `(rank_no,id)` задает полный порядок, пока оба компонента непусты и `id` уникален. Сортировочная оговорка `NULLS LAST` не меняет значение сравнения в `ON`. Для пар событий «строго раньше» и «предшествует в порядке журнала» тоже разные отношения: только во втором возможны равные моменты.

[Оглавление](README.md) · [Правила урока](../../../reference/module-03.md#урок-05) · [Документация](91-further-reading.md#sources)
