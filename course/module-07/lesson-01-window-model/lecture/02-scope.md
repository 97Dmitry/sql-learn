# Порядок расчета и расположение фильтра

## Definitions

Область расчета — набор строк, от которого зависит ответ. Область показа может быть уже. Отчет «дорогие товары со средней ценой категории» неоднозначен, пока не известно, входят ли в среднее дешевые товары.

## Core Examples

<!-- check:read -->
```sql
SELECT product_id,price,round(avg(price) OVER (),2) AS mean_visible
FROM products WHERE category_id=3 AND price>50 ORDER BY product_id;
```

```text
5 │ 79.90 │ 96.57
15 │ 79.90 │ 96.57
18 │ 129.90 │ 96.57
```

<!-- check:read -->
```sql
SELECT product_id,price,round(mean_price,2) AS mean_category
FROM (SELECT product_id,price,avg(price) OVER () AS mean_price
      FROM products WHERE category_id=3) AS scoped
WHERE price>50 ORDER BY product_id;
```

```text
5 │ 79.90 │ 59.28
15 │ 79.90 │ 59.28
18 │ 129.90 │ 59.28
```

Ключи совпали, средние различаются. Условие по категории можно было бы оставить снаружи, если бы окно было разбито по категории и фильтр удалял только **целые** разделы всех затронутых окон. Для общего `OVER ()` перенос такого условия внутрь уже меняет смысл.

## Counterexamples and Anti-Patterns

`WHERE price > avg(price) OVER (PARTITION BY category_id)` не пройдет анализ: строки для окна еще не определены. `HAVING` по той же причине не помогает. PostgreSQL 18 не поддерживает отдельную команду `QUALIFY`. Сначала назови расчет в подзапросе, затем используй его как входной столбец.

## Advanced Notes

`ORDER BY` внутри окна определяет последовательность вычисления. Внешний `ORDER BY` задает порядок предъявления. Добавление внутренней сортировки «для красоты» меняет рамку по умолчанию; внешний `LIMIT` не превращает общий итог в итог по видимой странице.

<!-- check:read -->
```sql
SELECT product_id,price, count(*) OVER () AS total_rows,
       count(*) OVER (ORDER BY price) AS through_price
FROM products WHERE category_id=3 ORDER BY product_id LIMIT 3;
```

```text
3 │ 25.50 │ 6 │ 3
4 │ 25.50 │ 6 │ 3
5 │ 79.90 │ 6 │ 5
```

## Hidden Pitfalls

Соединение с двумя отзывами удваивает вес товара еще **до** вычисления окна. Последующий `DISTINCT` может скрыть повтор строк, но уже не исправит среднее. Проверяй уникальность ключа непосредственно на входе окна. Вложить один оконный вызов в другой в том же уровне нельзя.

[Оглавление](README.md) · [Правила урока](../../../reference/module-07.md#урок-01) · [Документация](91-further-reading.md#sources)
