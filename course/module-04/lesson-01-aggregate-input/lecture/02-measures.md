# Единицы, тип результата и веса

## Core Examples

Сумма произведений и средняя по строкам отвечают на разные вопросы. Средняя закупочная цена за штуку при известных ценах требует деления стоимости на число штук. Нулевая сумма весов делает результат неопределенным.

<!-- check:read -->
```sql
SELECT round(avg(unit_price),2) AS per_line,
       round(sum(unit_price * quantity) / nullif(sum(quantity),0),2) AS per_unit,
       sum(quantity * unit_price - line_discount) AS net_lines
FROM order_items;
```

```text
235.85 │ 184.96 │ 7987.02
```

Здесь все позиции, независимо от статуса заказа; последнее поле не является денежной выручкой. Скидка `line_discount` задана на всю строку. Для неизвестных цен исключай соответствующие веса также из знаменателя. До суммирования денег убедись в единстве валюты или задай курс и момент пересчета.

<!-- check:read -->
```sql
SELECT pg_typeof(count(*)), pg_typeof(sum(1)), pg_typeof(sum(1::bigint)),
       pg_typeof(avg(1)), pg_typeof(avg(1::real));
```

```text
bigint │ bigint │ numeric │ numeric │ double precision
```

`min` и `max` возвращают значение того же типа, что вход, по порядку соответствующего типа. Для текста важна сортировка, для дат — хронология. Эти агрегаты не возвращают связанную строку.

<!-- check:read -->
```sql
SELECT min(sku COLLATE "C") AS first_code, max(sku COLLATE "C") AS last_code,
       min(released_on) AS oldest_release, max(released_on) AS newest_release
FROM products;
```

```text
ACC-200 │ STA-720 │ 2020-02-01 │ 2024-03-15
```

## Hidden Pitfalls

`sum(q * n)` с двумя `integer` может получить ошибку переполнения еще в умножении. Расширяй тип до операции. Две независимые крайние величины `max(price), max(rating)` могут принадлежать разным товарам. Для товара с максимальной ценой нужен отдельный договор о ничьих.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-01) · [Документация](91-further-reading.md#sources)
