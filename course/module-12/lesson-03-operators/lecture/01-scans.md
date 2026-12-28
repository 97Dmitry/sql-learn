# Пути доступа и места фильтрации

## Definitions

Путь доступа определяет, как исполнитель находит строки. `Seq Scan` последовательно просматривает страницы отношения, с возможностью ранней остановки. `Index Scan` получает адреса через индекс и обращается к куче; `Index Only Scan` при достаточной видимости страницы может обойтись данными индекса. Смотри `Heap Fetches`, а не только имя.

## Syntax and Forms

У `Bitmap Index Scan` выход — карта кандидатов. `BitmapAnd` и `BitmapOr` объединяют карты, `Bitmap Heap Scan` посещает страницы кучи, жертвуя сортировочным порядком исходного индекса. `Heap Blocks: exact` указывает страницы с известными позициями, `lossy` — страницы, для которых часть точности утрачена. Даже при `exact` сам метод доступа может возвращать кандидатов с перепроверкой.

```sql
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT product_id, price FROM academy.products
WHERE search_tags @> ARRAY['office'] AND price >= 50
ORDER BY price, product_id;
```

## Core Examples

Сначала установи, сколько строк мог бы убрать каждый предикат. Сравни с местом применения в своем плане.

<!-- check:read -->
```sql
SELECT count(*) AS seen, count(*) FILTER (WHERE search_tags @> ARRAY['office']) AS tagged,
       count(*) FILTER (WHERE search_tags @> ARRAY['office'] AND price >= 50) AS chosen
FROM academy.products;
```

```text
18 │ 4 │ 3
```

## Counterexamples and Anti-Patterns

`Recheck Cond` не доказывает, что была отброшена хотя бы одна запись. Ищи `Rows Removed by Index Recheck`. Это отдельный показатель от `Rows Removed by Filter`. Отсутствие индекса в плане для маленькой таблицы не свидетельствует о непригодности класса операторов.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-03) · [Документация](91-further-reading.md#sources)
