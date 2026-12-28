# Кого исключить после выбора границ

## Definitions

Исключение действует на отобранную рамку. `EXCLUDE NO OTHERS` ничего не меняет; `EXCLUDE CURRENT ROW` убирает одну строку; `EXCLUDE GROUP` — текущую и всех равных; `EXCLUDE TIES` — других равных. Равенство определяется ключом сортировки даже при `ROWS`. Отсутствовавшая в рамке строка ни одним вариантом не добавляется.

## Core Examples

<!-- check:read -->
```sql
SELECT id,t,
  sum(v) OVER (ORDER BY t RANGE UNBOUNDED PRECEDING EXCLUDE CURRENT ROW) AS other_rows,
  sum(v) OVER (ORDER BY t RANGE UNBOUNDED PRECEDING EXCLUDE GROUP) AS earlier,
  sum(v) OVER (ORDER BY t RANGE UNBOUNDED PRECEDING EXCLUDE TIES) AS with_self
FROM (VALUES (1,1,10),(2,1,30),(3,2,5)) AS e(id,t,v) ORDER BY t,id;
```

```text
1 │ 1 │ 30 │ ∅ │ 10
2 │ 1 │ 10 │ ∅ │ 30
3 │ 2 │ 40 │ 40 │ 45
```

Первая строка видит вторую при исключении только себя. Чтобы вычислить историю **строго до момента**, нужно исключить и соседей того же момента. У первого момента такая сумма неизвестна, ведь вход пуст.

<!-- check:read -->
```sql
SELECT id, count(*) OVER (ORDER BY id ROWS BETWEEN 1 PRECEDING AND 2 PRECEDING) AS n,
       sum(id) OVER (ORDER BY id ROWS BETWEEN 1 PRECEDING AND 2 PRECEDING) AS total
FROM (VALUES (1),(2)) AS v(id) ORDER BY id;
```

```text
1 │ 0 │ ∅
2 │ 0 │ ∅
```

## Hidden Pitfalls

`count(*)` возвращает ноль на пустой рамке. `count(value)=0` совместим и с непустой рамкой из одних `NULL`. `sum(value)` в обоих случаях дает пропуск. Конструкция `sum(value) OVER (...) - value` ошибается для неизвестной текущей величины и одиночного наблюдения.

## Advanced Notes

Диапазон за предыдущие 24 часа включая обе границы отличается от полуоткрытого `(t−24ч,t]`. Исключение текущей группы меняет правый край, оно не удаляет записи ровно сутки назад. Для другого включения границ может потребоваться отдельный отбор связанных строк с явными неравенствами.

[Оглавление](README.md) · [Правила урока](../../../reference/module-07.md#урок-03) · [Документация](91-further-reading.md#sources)
