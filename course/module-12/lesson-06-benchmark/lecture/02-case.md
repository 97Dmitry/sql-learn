# Сравнение в масштабе одной и многих строк

## Core Examples

Пример из смежной задачи: сумма комиссий всех попыток отдельно для каждого заказа пользователя, в валюте этого заказа. Совпадают ли результаты для заказов без попыток? Какой порядок выражен явно? Есть ли преимущество в предварительном чтении **всех** заказов, если запрос одного покупателя?

<!-- check:read -->
```sql
SELECT o.order_id, o.currency_code, coalesce((SELECT sum(p.fee_amount) FROM academy.payments p
                              WHERE p.order_id=o.order_id),0) AS fees
FROM academy.orders o WHERE o.user_id=2 ORDER BY o.order_id;
```

```text
2 │ USD │ 0.00
8 │ USD │ 4.40
17 │ USD │ 0
21 │ USD │ 0
29 │ EUR │ 8.00
```

<!-- check:read -->
```sql
SELECT o.order_id, o.currency_code, coalesce(t.fees,0) AS fees
FROM academy.orders o LEFT JOIN (
    SELECT order_id, sum(fee_amount) AS fees FROM academy.payments GROUP BY order_id
) t USING(order_id) WHERE o.user_id=2 ORDER BY o.order_id;
```

```text
2 │ USD │ 0.00
8 │ USD │ 4.40
17 │ USD │ 0
21 │ USD │ 0
29 │ EUR │ 8.00
```

## Logical Model

В первом варианте ищи число вызовов коррелированной части и индексное условие. Во втором — объем входа агрегата и стоимость соединения. Не делай вывода из формы текста: покажи план. Повтори для всех пользователей. При двух независимых дочерних фактах проверь, не возникло ли произведение при попытке получить один проход.

## Hidden Pitfalls

Для [набора событий](../../../module-08/lesson-07-data-generator/lecture/03-contract.md) повтори рассуждение при 1% и 80% строк. Если проверка [входа](../../../../scripts/check-lab-data.sql) не пройдена, отдели малую серию и укажи недостающее условие. Перед опытом зафиксируй критерий принятия: например, уменьшить медиану не менее чем на 15% на главном случае, без ухудшения контрольного более чем на 5%, без увеличения выдачи и без постоянного объекта. Это контракт конкретного эксперимента.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-06) · [Документация](91-further-reading.md#sources)
