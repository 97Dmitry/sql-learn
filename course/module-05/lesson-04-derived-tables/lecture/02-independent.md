# Независимые факты и сохранение ключа

## Core Examples

В отчете показаны позиции и попытки, независимо от статуса. Раздели вычисление каждой меры и только затем сопоставь итоги. В левой части нужна полная совокупность заказов.

<!-- check:read -->
```sql
SELECT o.order_id, coalesce(i.n,0) AS lines, i.value,
       coalesce(p.n,0) AS tries, p.attempted
FROM orders AS o
LEFT JOIN (SELECT order_id, count(*) AS n, sum(quantity*unit_price-line_discount) AS value
           FROM order_items GROUP BY order_id) AS i ON i.order_id=o.order_id
LEFT JOIN (SELECT order_id, count(*) AS n, sum(amount) AS attempted
           FROM payments GROUP BY order_id) AS p ON p.order_id=o.order_id
WHERE o.order_id IN (7,11,15) ORDER BY o.order_id;
```

```text
7 │ 1 │ 899.00 │ 0 │ ∅
11 │ 2 │ 155.40 │ 2 │ 310.80
15 │ 2 │ 1569.00 │ 2 │ 1569.00
```

Произведение строк при прямом соединении можно увидеть на тех же ключах. Сравнение по одному заказу, где обе стороны имеют по одной записи, недостаточно.

<!-- check:read -->
```sql
SELECT o.order_id, count(*) AS joined, count(i.order_item_id) AS line_copies,
       count(p.payment_id) AS payment_copies, sum(p.amount) AS duplicated_amount
FROM orders AS o LEFT JOIN order_items AS i USING (order_id)
LEFT JOIN payments AS p USING (order_id)
WHERE o.order_id IN (7,11,15) GROUP BY o.order_id ORDER BY o.order_id;
```

```text
7 │ 1 │ 1 │ 0 │ ∅
11 │ 4 │ 4 │ 4 │ 621.60
15 │ 4 │ 4 │ 4 │ 3138.00
```

## Advanced Notes

Проверка ключа: сгруппируй промежуточную выдачу по заявленному ключу и найди группы с `count(*) > 1`. Отсутствие нарушений на одном снимке — контроль данных. Доказательство по конструкции в примере дает сам `GROUP BY order_id`. Далее сопоставь суммы по каждой исходной таблице отдельно.

## Hidden Pitfalls

Переход через уровень не гарантирует исполнение «сначала целиком подзапрос». Планировщик вправе встроить простой подзапрос. Внутреннее ограничение с сортировкой задает состав выбранной порции, но для упорядоченного вывода нужен собственный внешний `ORDER BY`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-04) · [Документация](91-further-reading.md#sources)
