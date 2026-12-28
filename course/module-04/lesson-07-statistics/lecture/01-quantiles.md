# Порядковые статистики и интерполяция

## Definitions

Квантиль доли `p` описывает позицию в упорядоченной совокупности. Медиана соответствует `p=0.5`. Мода — наиболее частое значение. В PostgreSQL эти агрегаты с заданным порядком не учитывают пропуски в сортируемом входе.

## Syntax and Forms

`percentile_disc(доля) WITHIN GROUP (ORDER BY x)`, `percentile_cont(доля) WITHIN GROUP (ORDER BY x)`, `mode() WITHIN GROUP (ORDER BY x)`. Прямой аргумент доли вычисляется один раз для группы, выражение сортировки — для каждой входной строки. Доля от 0 до 1 включительно; `NULL` дает `NULL`, выход за диапазон вызывает ошибку.

## Logical Model

Пусть `n > 0`, позиции от 1. Для дискретного порога возьми позицию `max(1,ceil(p*n))`. Для непрерывного — `1+p*(n-1)` и взвесь соседей по дробной части. У `1,2,8,100` медианы соответственно 2 и 5, среднее 27.75. При сортировке по убыванию позиции отсчитываются от больших значений.

## Core Examples

<!-- check:read -->
```sql
SELECT avg(x), percentile_disc(0.5) WITHIN GROUP (ORDER BY x) AS observed,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY x) AS interpolated,
       percentile_disc(0.5) WITHIN GROUP (ORDER BY x DESC) AS from_top
FROM (VALUES (1),(2),(8),(100),(NULL)) AS v(x);
```

```text
27.7500000000000000 │ 2 │ 5 │ 8
```

<!-- check:read -->
```sql
SELECT quantity, count(*) AS lines, round(avg(unit_price),2) AS mean,
       percentile_disc(0.5) WITHIN GROUP (ORDER BY unit_price) AS middle_price,
       percentile_cont(ARRAY[0.25,0.5,0.75]) WITHIN GROUP (ORDER BY unit_price) AS quartiles
FROM order_items JOIN orders USING (order_id)
WHERE currency_code = 'USD'
GROUP BY quantity ORDER BY quantity;
```

```text
1 │ 29 │ 277.82 │ 79.90 │ {45,79.9,320}
2 │ 9 │ 56.21 │ 25.50 │ {25.5,25.5,45}
3 │ 2 │ 15.00 │ 15.00 │ {15,15,15}
```

Здесь сравнимы цены в одной валюте, у каждой позиции одинаковый вес, количество единиц служит ключом. Массив долей возвращает массив той же формы. Дискретная форма сохраняет тип сортируемого выражения; непрерывная работает с `double precision` либо `interval`. Для точного денежного порога учитывай переход к двоичной арифметике.

<!-- check:read -->
```sql
SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY shipped_at-created_at) AS median_wait,
       mode() WITHIN GROUP (ORDER BY order_status) AS frequent_state
FROM orders;
```

```text
21:25:00 │ paid
```

## Counterexamples and Anti-Patterns

При ничьей мод `mode()` выбирает одну из наиболее частых величин. Контракт «все лидеры» или «предпочесть более выгодный статус» требует другого решения. Дискретный 95-й процентиль не обещает ровно 5% строк строго выше: на границе встречаются повторы.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-07) · [Документация](91-further-reading.md#sources)
