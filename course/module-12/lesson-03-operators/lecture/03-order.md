# Сортировка, группировка и окна

## Definitions

Полный `Sort` обычно читает весь вход до выдачи. `top-N heapsort` уменьшает память для отбора начала, но все равно должен увидеть кандидатов. `Incremental Sort` при наличии `Presorted Key` досортировывает группы по недостающим ключам и может выдать первые группы раньше.

```sql
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT order_status, count(*) AS n
FROM academy.orders GROUP BY order_status ORDER BY n DESC, order_status LIMIT 3;
```

## Core Examples

Наблюдение одной инициализации: `Seq Scan` выдал 31 строку, `HashAggregate` собрал 6 групп в одном пакете, `Sort` применил `quicksort` (25 kB), `Limit` взял 3. Сам `Sort` показал 3 выходных строки: родитель не попросил остальных. Это не доказывает сортировку только трех исходных групп.

<!-- check:read -->
```sql
SELECT order_status, count(*) AS n FROM academy.orders
GROUP BY order_status ORDER BY n DESC, order_status LIMIT 3;
```

```text
paid │ 13
delivered │ 7
new │ 6
```

### Ключ группы и условие после свёртки

`HashAggregate` на этом входе накапливает состояние по хешу ключа. Для окончательных счётчиков ему нужно увидеть все строки. Следи за числом групп, `Batches`, памятью и работой с диском. `GroupAggregate` может завершить текущую группу при смене ключа в упорядоченном потоке. Сначала установи, откуда берётся этот порядок: из индекса или из сортировки, которая сама могла потребовать всего входа.

Условия из [04.03](../../../module-04/lesson-03-having/lecture/README.md) принадлежат разным логическим уровням. Проверь, куда они попали физически. Добавь перед запросом `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` и найди **два разных** `Filter`.

<!-- check:read -->
```sql
SELECT user_id, array_agg(order_id ORDER BY order_id)
FROM academy.orders
GROUP BY user_id
HAVING user_id <= 5 AND count(*) >= 2
ORDER BY user_id;
```

```text
1 │ {1,5,16,20,23}
2 │ {2,8,17,21,29}
4 │ {3,18,22}
```

В снятом плане условие по ключу ушло к `Seq Scan`: осталось 14 заказов. `Sort` подготовил `(user_id, order_id)` для групп и порядка внутри массивов. `GroupAggregate` исключил одну группу по `count(*)`, передал три. Поле `Rows Removed by Filter` на этих уровнях измеряет разные единицы. Если порядок организован внутри агрегата, отдельный `Sort` для него может быть не виден.

### Несколько уровней итога

```sql
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT user_id, count(*) FROM academy.orders
GROUP BY GROUPING SETS ((user_id), ());
```

На стенде `MixedAggregate` получил 31 строку и выдал 14: `Hash Key: user_id` обслужил 13 групп, `Group Key: ()` — общий итог. У иных наборов ищи несколько ключей хеширования, фазы сортировки либо их сочетание. Число уровней отчёта не задаёт число полных чтений таблицы.

Контрпример переносу `HAVING` в `WHERE`: при тех же двух уровнях `HAVING user_id <= 5` отбросит общий итог с подставленным `NULL`. `WHERE user_id <= 5` оставит итог по сокращённому входу. Для обычного `GROUP BY user_id` без итоговых строк этот конкретный предикат можно перенести.

### Порядок для окна

```sql
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT product_id, category_id,
       row_number() OVER (PARTITION BY category_id ORDER BY price DESC, product_id)
FROM academy.products ORDER BY category_id, price DESC, product_id;
```

## Hidden Pitfalls

В измерении `WindowAgg` получил 18 строк после `Sort`, максимальное хранилище узла — 17 kB. При другом наборе функций часть раздела может потребоваться целиком, например ради последней строки. Несколько несовместимых порядков могут потребовать нескольких сортировок. Итоговый `ORDER BY` проверяй независимо от порядка внутри `OVER`.

Для двух функций на одной спецификации окна возможен общий `WindowAgg`. Разные рамки при тех же ключах могут дать несколько таких узлов подряд без новой сортировки. В скользящем агрегате важна ещё стоимость выхода строки из рамки: если доступна обратная переходная функция, можно вычесть вклад покинувшей строки. Если пересчёт нужен заново, одно и то же число сортировок скрывает разный объём вычислений. Сравнивай одинаковые данные и результаты, ширину рамки и фактическую работу, а не только число узлов.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-03) · [Документация](91-further-reading.md#sources)
