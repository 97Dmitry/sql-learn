# Пошаговый итог и доля

## Definitions

Накопительный итог — агрегат от фиксированного начала до текущей позиции или момента. Баланс после движения равен начальному остатку **плюс** сумма последующих движений. Если журнал начинается с продажи и входящего остатка нет, его отрицательное изменение само по себе не доказывает отрицательный складской запас.

## Syntax and Forms

`sum(delta) OVER (PARTITION BY key ORDER BY at, id ROWS UNBOUNDED PRECEDING)` — сумма по позициям. Для положительных движений можно применить `sum(delta) FILTER (WHERE delta>0) OVER (...)`: отрицательные движения остаются в выдаче и занимают позиции, но не входят в этот агрегат.

## Core Examples

<!-- check:read -->
```sql
SELECT event_id,created_at,quantity_change,
  sum(quantity_change) OVER (ORDER BY created_at,event_id ROWS UNBOUNDED PRECEDING) AS after_event,
  sum(quantity_change) OVER (ORDER BY created_at RANGE UNBOUNDED PRECEDING) AS after_moment
FROM inventory_events WHERE variant_id=3 ORDER BY created_at,event_id;
```

```text
4 │ 2024-02-20 03:00:00+00 │ 10 │ 10 │ 10
5 │ 2024-03-02 03:10:00+00 │ -1 │ 9 │ 9
26 │ 2024-04-09 08:20:00+00 │ -1 │ 8 │ 7
27 │ 2024-04-09 08:20:00+00 │ -1 │ 7 │ 7
```

Для событий 26 и 27 известен единый момент. В одной трактовке после каждого списания показывается новая величина, в другой обе строки получают итог всей пары. Одинаковый конечный результат не определяет промежуточный.

## Logical Model

Для доли сначала обозначь единицу числителя. Сумме платежа соответствует знаменатель из платежей того же набора и валюты. Нельзя делить одну попытку оплаты на стоимость всех позиций, называя результат долей в оплатах.

<!-- check:read -->
```sql
SELECT order_id,payment_id,amount,
       sum(amount) OVER (PARTITION BY order_id) AS captured,
       round(100.0*amount / nullif(sum(amount) OVER (PARTITION BY order_id),0),2) AS pct
FROM payments WHERE payment_status='captured' AND order_id IN (11,15)
ORDER BY order_id,payment_id;
```

```text
11 │ 11 │ 155.40 │ 155.40 │ 100.00
15 │ 14 │ 800.00 │ 1569.00 │ 50.99
15 │ 15 │ 769.00 │ 1569.00 │ 49.01
```

## Counterexamples and Anti-Patterns

Добавление `ORDER BY payment_id` в знаменатель по умолчанию превратит его в накопленный. Первая ненулевая попытка даст 100% даже при нескольких оплатах. Приведение к дробному типу после целочисленного деления не восстановит потерянную долю.

## Hidden Pitfalls

Возвраты со знаком минус могут сделать нетто-итог нулевым или дать долю выше 100%. Согласуй выбор валовых или чистых сумм. Для трех равных наблюдений округление до сотых частями дает 99.99%. Распределение остатка — отдельное бизнес-правило.

[Оглавление](README.md) · [Правила урока](../../../reference/module-07.md#урок-05) · [Документация](91-further-reading.md#sources)
