# Функциональная зависимость и детальность

## Definitions

Функциональная зависимость `K → X` означает, что у одного `K` не может быть разных `X`. Требование к неагрегированному выражению — получить однозначное значение для группы. Достаточно построить его из сгруппированных выражений или воспользоваться распознаваемой зависимостью.

## Core Examples

<!-- check:read -->
```sql
SELECT p.product_id, p.sku, p.product_name, count(r.review_id) AS reviews
FROM products AS p LEFT JOIN product_reviews AS r USING (product_id)
WHERE p.product_id BETWEEN 1 AND 5
GROUP BY p.product_id ORDER BY p.product_id;
```

```text
1 │ LAP-100 │ Aster 13 │ 2
2 │ LAP-110 │ Aster 15 Pro │ 1
3 │ ACC-200 │ Orbit Mouse │ 1
4 │ ACC-201 │ Orbit Mouse │ 1
5 │ ACC-210 │ Nebula Keyboard │ 0
```

Здесь `sku` принадлежит строке `products`, определенной первичным ключом. `r.review_title` брать нельзя: к одному товару возможны разные отзывы. `GROUP BY p.product_id,r.review_title` создаст другой отчет. Случайный прием `min(review_title)` меняет вопрос на лексикографический минимум.

## Advanced Notes

Распознавание в PostgreSQL 18 ограничено. Логически достаточный `UNIQUE NOT NULL` в общем случае не снимает проверку группировки. Нельзя рассчитывать на перенос зависимости через представление, производную таблицу или равенство в `JOIN`. Для переносимого SQL перечисляй стабильные ключ и подписи или присоединяй подписи к готовому итогу.

## Hidden Pitfalls

После внешнего соединения несколько левых записей без пары получат одно и то же пустое значение ключа правой стороны. Если сгруппировать по нему, все эти объекты сольются. Группируй по идентификатору сохраняемой сущности.

<!-- check:read -->
```sql
SELECT o.order_id, count(*) AS joined_rows, count(p.payment_id) AS attempts
FROM orders AS o LEFT JOIN payments AS p USING (order_id)
WHERE o.order_id IN (7,12,15)
GROUP BY o.order_id ORDER BY o.order_id;
```

```text
7 │ 1 │ 0
12 │ 1 │ 0
15 │ 2 │ 2
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-02) · [Документация](91-further-reading.md#sources)
