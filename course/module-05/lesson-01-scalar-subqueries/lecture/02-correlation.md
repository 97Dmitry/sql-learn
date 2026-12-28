# Ссылка наружу и доказательство единственности

## Definitions

В коррелированном подзапросе имя из внешнего уровня имеет значение текущей строки этого уровня. В рамках одной логической оценки это параметр. Квалифицируй имена с обеих сторон: совпадение внутренних имен может превратить сравнение с внешней таблицей в сравнение поля с собой.

## Core Examples

<!-- check:read -->
```sql
SELECT p.product_id,
       (SELECT h.price FROM price_history AS h
        WHERE h.product_id = p.product_id
        ORDER BY h.valid_from DESC, h.price_history_id DESC LIMIT 1) AS latest,
       (SELECT count(*) FROM price_history AS h
        WHERE h.product_id = p.product_id) AS versions
FROM products AS p WHERE p.product_id IN (1,4,10) ORDER BY p.product_id;
```

```text
1 │ 899.00 │ 2
4 │ ∅ │ 0
10 │ 315.00 │ 3
```

Существуют три разных обоснования: ключ ограничивает мощность отношения, агрегат без обычных ключей сводит вход, заданный приоритет отбирает запись. У первого отсутствие строки может быть дефектом, у второго `HAVING` может убрать единственный результат, у третьего `WITH TIES` способно нарушить единственность.

## Advanced Notes

Некоррелированный подзапрос часто вычисляется как `InitPlan` один раз; зависимый `SubPlan` может повторяться много раз. Семантика не задает число вызовов. Прежде чем переписывать на соединение, проверь сохранение строки без пары и ошибку при двух парах. Экономию измеряй по циклам и чтениям.

## Hidden Pitfalls

Если внутри агрегата находятся только ссылки на внешний уровень, PostgreSQL может отнести сам агрегат к внешнему уровню. Это меняет группировку целого запроса. Используй явные имена источников и проверяй, какой набор строк измеряет каждый `avg` или `count`.

<!-- check:read -->
```sql
SELECT u.user_id, (SELECT max(o.created_at) FROM orders AS o
                    WHERE o.user_id = u.user_id) AS last_order,
       (SELECT o.order_number FROM orders AS o WHERE o.user_id = u.user_id
        ORDER BY o.created_at DESC, o.order_id DESC LIMIT 1) AS last_number
FROM users AS u WHERE u.user_id BETWEEN 1 AND 4 ORDER BY u.user_id;
```

```text
1 │ 2024-04-05 05:10:00+00 │ ORD-2024-0016
2 │ 2024-04-08 05:00:00+00 │ ORD-2024-0017
3 │ ∅ │ ∅
4 │ 2024-04-09 03:30:00+00 │ ORD-2024-0018
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-01) · [Документация](91-further-reading.md#sources)
