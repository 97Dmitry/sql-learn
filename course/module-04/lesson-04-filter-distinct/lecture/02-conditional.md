# Условный вход и нулевой вклад

## Syntax and Forms

`агрегат(аргументы) FILTER (WHERE условие)`. Это стандартный SQL с поддержкой в PostgreSQL. Допустим рядом с `DISTINCT`; `count(*) FILTER (...)` считает строки без проверки конкретного поля.

## Core Examples

<!-- check:read -->
```sql
SELECT payment_method, count(*) AS attempts,
       count(DISTINCT order_id) FILTER (WHERE payment_status = 'captured') AS settled_orders,
       sum(amount) FILTER (WHERE payment_status = 'captured') AS gross
FROM payments GROUP BY payment_method ORDER BY payment_method;
```

```text
bank_transfer │ 5 │ 3 │ 1743.00
card │ 10 │ 7 │ 3913.50
cash │ 1 │ 1 │ 106.00
wallet │ 3 │ 1 │ 155.40
```

Для `sum` по обычному числовому выражению и совместимых типах `CASE WHEN p THEN x END` дает неизвестный аргумент на прочих строках, который `sum` пропускает. Ветка `ELSE 0` добавляет реальные нули. Особенно опасно это для знаменателя `avg`.

<!-- check:read -->
```sql
SELECT g, sum(x) FILTER (WHERE ok) AS only_true,
       sum(CASE WHEN ok THEN x END) AS no_else,
       sum(CASE WHEN ok THEN x ELSE 0 END) AS with_zero,
       count(CASE WHEN ok THEN 1 ELSE 0 END) AS counted
FROM (VALUES (1,4,false),(1,3,NULL),(2,NULL,true),(3,2,true),(3,5,false)) AS v(g,x,ok)
GROUP BY g ORDER BY g;
```

```text
1 │ ∅ │ ∅ │ 0 │ 2
2 │ ∅ │ ∅ │ ∅ │ 1
3 │ 2 │ 2 │ 2 │ 2
```

## Hidden Pitfalls

В группе 1 даже `count(CASE ... ELSE 0 END)` равен двум. Группа 2 содержит отобранную строку с неизвестным `x`. Чтобы отличить ее от отсутствия совпадений, рядом выводят счет отобранных строк и счет известных значений. Для агрегата, сохраняющего `NULL`, отсутствие `ELSE` тоже не дает общей эквивалентности.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-04) · [Документация](91-further-reading.md#sources)
