# Край рамки и край всей истории

## Definitions

Первое, последнее и n-е значение берутся из фактически доступных строк рамки, после исключений. Нумерация для `nth_value(v,n)` начинается с 1 от ее начала. Если строки нет, результат пропущен. `n` должен быть положительным; выбор `FROM LAST` в PostgreSQL 18 не поддержан.

## Core Examples

<!-- check:read -->
```sql
SELECT price_history_id,price,
       first_value(price) OVER (ORDER BY valid_from,price_history_id) AS initial,
       last_value(price) OVER (ORDER BY valid_from,price_history_id) AS so_far,
       last_value(price) OVER (ORDER BY valid_from,price_history_id
           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS final
FROM price_history WHERE product_id=10 ORDER BY valid_from,price_history_id;
```

```text
9 │ 349.00 │ 349.00 │ 349.00 │ 315.00
10 │ 320.00 │ 349.00 │ 320.00 │ 315.00
16 │ 315.00 │ 349.00 │ 315.00 │ 315.00
```

На первой строке стандартная рамка уже заканчивается. В столбце `so_far` при полном порядке значение поэтому всегда текущее. Если убрать код версии, в конце равного момента окажется одна из двух цен, и выбор последней внутри ничьей станет неопределенным.

<!-- check:read -->
```sql
SELECT price_history_id,price,
       nth_value(price,2) OVER (ORDER BY valid_from,price_history_id) AS second_so_far,
       nth_value(price,2) OVER (ORDER BY valid_from DESC,price_history_id DESC
          ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING) AS penultimate
FROM price_history WHERE product_id=10 ORDER BY valid_from,price_history_id;
```

```text
9 │ 349.00 │ ∅ │ 320.00
10 │ 320.00 │ 320.00 │ 320.00
16 │ 315.00 │ 320.00 │ 320.00
```

## Advanced Notes

Для n-й строки от конца всего раздела можно обратить порядок по **всем** ключам и явно взять весь раздел. При nullable-ключах обрати и положение пропусков. При скользящей рамке нужно преобразовать сами границы, иначе вопрос изменится.

## Hidden Pitfalls

Окончательная цена среди отфильтрованных версий может отличаться от цены на дату каждой строки и от текущей цены в `products`. История может быть неполной. Сформулируй, какая дата публикации допустима, и не используй будущие события как признаки в прогнозе.

[Оглавление](README.md) · [Правила урока](../../../reference/module-07.md#урок-04) · [Документация](91-further-reading.md#sources)
