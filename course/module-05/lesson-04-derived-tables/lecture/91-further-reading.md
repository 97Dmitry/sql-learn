# Дополнительное чтение

## Область видимости псевдонима

В главе о табличных выражениях сравни псевдоним подзапроса и псевдоним соединения в скобках. Возьми соединение `orders AS o` с `order_items AS i` и дай всему соединению имя `q`. Можно ли после этого обратиться к `i.quantity` снаружи? Что изменит список имён столбцов после `q`?

## Вес заказа в среднем

Два заказа стоят 100 и 400. Для первого использовали один способ оплаты, для второго два. Рассчитай среднюю стоимость заказа, а затем среднее по строкам после соединения со сводкой по заказу и способу оплаты. Почему разница исчезнет, если оба заказа оплачены одинаковым числом способов?

## Источники

- [PostgreSQL 18 · Порядок внутри агрегата](https://www.postgresql.org/docs/18/sql-expressions.html#SYNTAX-AGGREGATES)
- [PostgreSQL 18 · Табличные выражения, соединения и LATERAL](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL 18 · Синтаксис и правила выполнения SELECT](https://www.postgresql.org/docs/18/sql-select.html)
- [PostgreSQL 18 · Выходные столбцы и DISTINCT ON](https://www.postgresql.org/docs/18/queries-select-lists.html)
- [PostgreSQL 18 · Общие табличные выражения и материализация](https://www.postgresql.org/docs/18/queries-with.html)

[К оглавлению](README.md)
