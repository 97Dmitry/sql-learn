# Календарь и принадлежность события

## Definitions

Когорта заказов — множество заказов, отобранных по дате создания. У такой когорты можно подсчитать **текущую** сумму относящихся к ней списаний; это не реконструкция того, что было известно на дату создания. Денежный поток за день учитывает платежи по их собственной дате.

Статус `captured` и известное время `captured_at` — разные признаки. Если договор определяет списание по статусу, пропуск времени не исключает сумму из итога по заказу. Отнести ее к конкретным суткам нельзя. Подстановка `paid_at` или даты заказа меняет определение показателя. При сверке отдельно посчитай суммы с неизвестным временем в каждой валюте.

## Syntax and Forms

Для календаря дат от `lo` включительно до `hi` исключительно удобно `generate_series(0, hi-lo-1)` и `lo+i`: разность дат целочисленная. Для `timestamptz` явно переводи локальные полуночи в моменты времени и используй полуоткрытые границы. Здесь календарь в UTC.

## Logical Model

Возьми за основу дни, задай валюту USD, включи заказы всех статусов. Сначала сведи выбранные платежи к заказу, затем к дню заказа. Нулевой денежный вклад у заказа без списания не исключает его из числа заказов. Фильтр по состоянию платежа относится к входу платежного расчета.

## Core Examples

<!-- check:read -->
```sql
WITH params(lo,hi) AS (VALUES (date '2024-04-01',date '2024-04-06')),
days AS (SELECT lo+i AS day FROM params CROSS JOIN LATERAL generate_series(0,hi-lo-1) AS s(i)),
scope AS (
  SELECT order_id,(created_at AT TIME ZONE 'UTC')::date AS day
  FROM orders CROSS JOIN params
  WHERE currency_code='USD' AND created_at>=lo::timestamp AT TIME ZONE 'UTC'
    AND created_at<hi::timestamp AT TIME ZONE 'UTC'
), receipts AS (
  SELECT order_id,sum(amount) AS amount FROM payments
  WHERE payment_status='captured' GROUP BY order_id
), daily AS (
  SELECT day,count(*) AS n,count(r.order_id) AS paid_n,sum(r.amount) AS paid
  FROM scope s LEFT JOIN receipts r USING(order_id) GROUP BY day
)
SELECT d.day,coalesce(n,0) AS n,coalesce(paid_n,0) AS paid_n,coalesce(paid,0) AS usd
FROM days d LEFT JOIN daily USING(day) ORDER BY d.day;
```

```text
2024-04-01 │ 1 │ 0 │ 0
2024-04-02 │ 0 │ 0 │ 0
2024-04-03 │ 1 │ 1 │ 1569.00
2024-04-04 │ 0 │ 0 │ 0
2024-04-05 │ 1 │ 0 │ 0
```

Внутреннее `count(*)` в `daily` считает заказы. Если перенести его к последнему соединению с календарем, появится одна строка даже на пустой день. `paid_n` считает заказы с хотя бы одним выбранным платежом. Для заказа с двумя списаниями количество таких заказов по-прежнему единица.

<!-- check:read -->
```sql
SELECT o.order_id,o.created_at,p.captured_at,p.amount
FROM orders o JOIN payments p USING(order_id)
WHERE p.payment_status='captured' AND o.order_id IN (11,15)
ORDER BY o.order_id,p.payment_id;
```

```text
11 │ 2024-03-24 08:10:00+00 │ 2024-03-24 08:20:00+00 │ 155.40
15 │ 2024-04-03 12:00:00+00 │ 2024-04-03 12:06:00+00 │ 800.00
15 │ 2024-04-03 12:00:00+00 │ 2024-04-04 03:25:00+00 │ 769.00
```

## Counterexamples and Anti-Patterns

Фильтр `captured_at < hi` задает дополнительное условие по времени самого списания. Если отчет про события за период, отбери платежи им, а корзины заказов от даты создания могут вообще не понадобиться. Для отчета о состоянии на конец прошлого месяца недостаточно текущего `payment_status`: нужен журнал изменений или снимок на срез.

## Hidden Pitfalls

`generate_series` включает достижимую правую границу. Если правая полночь принадлежит уже следующему выпуску, лишний день занижает среднее, хотя денежная сумма может не измениться. Локальные сутки в зонах с переводом часов могут занимать 23 или 25 часов.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-05) · [Документация](91-further-reading.md#sources)
