# Как читать родителя и повторный вызов

## Definitions

Узел — исполнитель операции. Отступы показывают вложенность; родитель запрашивает результат у детей. Для анализа потока иди от листьев наверх, для причины досрочного завершения — от потребителя вниз. `rows` — сколько выдано, а не сколько пришлось посетить.

## Syntax and Forms

`EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` исполняет запрос, собирает число строк, работу с блоками и общее время, отключая измерение часов на каждом узле. В PG18 `ANALYZE` подразумевает `BUFFERS`, явно указываем для читаемости. Вариант `FORMAT JSON` удобен для автоматического разбора. `VERBOSE` добавит выходные выражения, `SETTINGS` — влияющие на планирование отклонения от встроенных настроек.

```sql
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT o.order_id, i.quantity
FROM academy.orders o JOIN academy.order_items i USING (order_id)
WHERE o.user_id=1 ORDER BY o.order_id, i.order_item_id;
```

## Core Examples

На предыдущей версии данных (19 заказов) в PostgreSQL 18.7 получился такой план. Сохраним его для разбора повторных вызовов. Здесь и далее обозначения сокращены.

```text
Sort  cost=14.63..14.81 rows=72  actual rows=7.00 loops=1  hit=10
  Sort Key: o.order_id, i.order_item_id   quicksort 25kB
  -> Nested Loop  rows=72  actual rows=7.00 loops=1  hit=7
       -> Seq Scan on orders o  rows=1  actual rows=3.00 loops=1 hit=1
            Filter: user_id=1   Rows Removed by Filter: 16
       -> Bitmap Heap Scan on order_items i  rows=3  actual rows=2.33 loops=3 hit=6
            Recheck Cond: order_id=o.order_id  Heap Blocks: exact=3
            -> Bitmap Index Scan on idx_order_items_order_id
                 rows=3  actual rows=2.33 loops=3  hit=3  Index Searches: 3
```

## Logical Model

На внешнем входе 3 заказа вместо оцененного 1. Внутренний вызван 3 раза, показанные `2.33 × 3 ≈ 7` — с округлением. Оценку параметризованного поиска `3` сравниваем с `2.33`, оценку соединения `72` — с `7`. Оценка мощности соединения вычисляется для отношения в целом, произведение напечатанных дочерних оценок не обязано ее восстанавливать.

Тот же запрос на свежем стенде с 31 заказом в одном прогоне PostgreSQL 18.7:

```text
Sort  rows=5  actual rows=7.00 loops=1
  -> Hash Join  rows=5  actual rows=7.00 loops=1
       Hash Cond: i.order_id=o.order_id
       -> Seq Scan on order_items i  rows=40  actual rows=40.00 loops=1
       -> Hash  rows=1  actual rows=5.00 loops=1
            -> Seq Scan on orders o  rows=1  actual rows=5.00 loops=1
                 Filter: user_id=1   Rows Removed by Filter: 26
```

Теперь в хеш-таблицу попали пять заказов, а позиции прочитаны одним проходом. У заказов 20 и 23 позиций нет, поэтому внутреннее соединение по-прежнему выдаёт семь строк для трёх заказов. Проверим распределение этих строк. Конкретный алгоритм может меняться вместе со статистикой и настройками.

<!-- check:read -->
```sql
SELECT o.order_id, count(*) AS positions
FROM academy.orders o JOIN academy.order_items i USING (order_id)
WHERE o.user_id=1 GROUP BY o.order_id ORDER BY o.order_id;
```

```text
1 │ 2
5 │ 2
16 │ 3
```

## Counterexamples and Anti-Patterns

Корень сортировки повторяет ошибку оценки соединения. Менять способ сортировки из-за `72` в первом плане нет оснований. Проверь обе таблицы в `pg_stats`, размер, распределение ключей и соответствие фактического результата. Если потребитель выше взял только часть данных, пометь оценку полного прохода несопоставимой. `never executed` означает, что стоимость исполнения этой ветви данным прогоном не проверена.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-02) · [Документация](91-further-reading.md#sources)
