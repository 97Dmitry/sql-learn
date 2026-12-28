# Группы, устранение повторов и страницы

## Logical Model

Цепочка для данного случая: исходные строки → `WHERE` → группировка и обычные агрегаты → `HAVING` → оконные вычисления → сопоставление выходных строк для `DISTINCT` → порядок выдачи → ограничение. Для `DISTINCT ON` принцип выбора первой строки зависит от `ORDER BY`. Схема описывает логическую зависимость, а не момент вычисления каждого скалярного выражения.

## Core Examples

<!-- check:read -->
```sql
SELECT user_id,count(*) AS orders_n, count(*) OVER () AS customers,
       sum(count(*)) OVER () AS orders_in_cohort
FROM orders GROUP BY user_id HAVING count(*)>=2
ORDER BY orders_n DESC,user_id LIMIT 2;
```

```text
1 │ 5 │ 7 │ 25
2 │ 5 │ 7 │ 25
```

Входом окна стали только покупатели с повторными заказами. Полный размер этой когорты останется виден даже в первых двух строках. Если на пустой странице нет строк, такой способ не вернет и размер когорты.

<!-- check:read -->
```sql
SELECT DISTINCT user_id,row_number() OVER (ORDER BY order_id) AS pos
FROM orders WHERE user_id IN (1,2) ORDER BY pos;
```

```text
1 │ 1
2 │ 2
1 │ 3
2 │ 4
1 │ 5
2 │ 6
1 │ 7
2 │ 8
1 │ 9
2 │ 10
```

<!-- check:read -->
```sql
SELECT user_id,row_number() OVER (ORDER BY user_id) AS pos
FROM (SELECT DISTINCT user_id FROM orders WHERE user_id IN (1,2)) AS customers
ORDER BY pos;
```

```text
1 │ 1
2 │ 2
```

Уникальная сквозная позиция разрушила совпадение проекций. Во втором варианте сначала определили пользователей, затем позиции. Номер с перезапуском в каждом разделе не гарантирует глобальной уникальности, если ключ раздела не выведен.

## Hidden Pitfalls

Нельзя написать `sum(lag(x) OVER w) OVER w`. Для накопления предыдущих величин назови их в подзапросе, затем вычисли второе окно. Сохрани ключи для разбиения и полного порядка на обоих уровнях: внешний запрос не наследует порядок как свойство отношения.

<!-- check:read -->
```sql
WITH steps AS (
  SELECT order_id,history_id,changed_at,
         changed_at-lag(changed_at) OVER w AS delta
  FROM order_status_history WHERE order_id=8
  WINDOW w AS (PARTITION BY order_id ORDER BY changed_at,history_id)
)
SELECT history_id,delta,sum(delta) OVER (ORDER BY changed_at,history_id ROWS UNBOUNDED PRECEDING) AS elapsed
FROM steps ORDER BY changed_at,history_id;
```

```text
20 │ ∅ │ ∅
21 │ 00:05:00 │ 00:05:00
22 │ 23:55:00 │ 24:00:00
45 │ 6 days │ 6 days 24:00:00
46 │ 00:00:00 │ 6 days 24:00:00
```

У первого события сумма неизвестна. Нулевой старт можно задать как отдельное правило, если это начало измеренного интервала. Чужую историю до первой строки такое допущение не восстанавливает.

[Оглавление](README.md) · [Правила урока](../../../reference/module-07.md#урок-06) · [Документация](91-further-reading.md#sources)
