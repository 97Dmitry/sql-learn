# Повторы, множества и рабочая таблица

## Logical Model

Запиши ключ сравнения и кратность результата **до** чтения плана. Для `SELECT DISTINCT` ключом служит вся проекция, для `DISTINCT ON` — названные выражения. В `count(DISTINCT x)` сравниваются значения `x` внутри группы. Ни один из этих договоров не требует отдельного узла с именем `Distinct`.

## Core Examples

На одном экземпляре PostgreSQL 18.7 наблюдались следующие варианты. Сними планы заново, добавив перед каждым запросом `EXPLAIN (ANALYZE, TIMING OFF, BUFFERS)`. При отличии названий найди место, где меняется число строк.

```sql
SELECT DISTINCT user_id FROM academy.orders;

SELECT DISTINCT ON (user_id) user_id, order_id
FROM academy.orders ORDER BY user_id, created_at DESC, order_id DESC;

SELECT count(DISTINCT order_id) FROM academy.order_items;
```

- В первом случае `HashAggregate` с `Group Key: user_id` хранил ключи; сортировка результата не требовалась. Альтернатива — `Unique` на упорядоченном входе.
- Во втором `Sort` подготовил три ключа, `Unique` сохранил первую строку каждой серии одинаковых `user_id`. Полезный индекс может убрать отдельный `Sort`, но не требование к порядку выбора победителя.
- В третьем `Sort` по `order_id` стоял под `Aggregate`. Повторы отбрасываются в механизме агрегации. Сравнение может потребовать отдельной внутренней сортировки, даже когда в дереве не видно `Unique`.

### Сколько экземпляров оставить

```sql
SELECT user_id FROM academy.orders
INTERSECT ALL
SELECT user_id FROM academy.wishlist_items;
```

В измерении `HashSetOp Intersect All` получил два входа и сопоставил кратности каждого ключа. Вариант `SetOp` работает с упорядоченными потоками. Замени оператор на `UNION ALL`: на стенде остался `Append`, объединяющий потоки без исключения повторов. Для `UNION` над `Append` появился `HashAggregate`. Нельзя переносить наблюдаемый порядок чтения ветвей в требования к выдаче.

У [операций над наборами](../../../module-05/lesson-06-set-operations/lecture/README.md) собственные правила сравнения пропусков. Проверь пример: в первой ветви две единицы, во второй три. Сколько экземпляров останется у `NULL`?

<!-- check:read -->
```sql
WITH a(n) AS (VALUES (1),(1),(2),(NULL)), b(n) AS (VALUES (1),(1),(1),(3),(NULL))
SELECT n, count(*)
FROM (SELECT n FROM a INTERSECT ALL SELECT n FROM b) AS matched
GROUP BY n ORDER BY n NULLS LAST;
```

```text
1 │ 2
∅ │ 1
```

В результате `INTERSECT ALL` до свёртки три строки. Соединение по `=` дало бы шесть пар единиц и потеряло бы оба пропуска. `Hash Join` и `HashSetOp` оба используют хеширование, но по-разному обрабатывают совпавшие ключи.

## Advanced Notes

### Рабочий вход рекурсии

```sql
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
WITH RECURSIVE path(i) AS (
    VALUES (1)
    UNION ALL
    SELECT i+1 FROM path WHERE i<4
)
SELECT i FROM path ORDER BY i DESC;
```

`Recursive Union` обозначает выполнение [итераций](../../../module-06/lesson-03-recursion/lecture/README.md) даже в случае `UNION ALL`. Начальная ветвь дала единицу. `WorkTable Scan` читает очередную порцию, последовательно передавая рекурсивной ветви 1, 2 и 3. На четвёртом проходе строка с 4 не прошла фильтр, новой порции нет. В измерении `actual rows=0.75 loops=4`: три выданные строки за четыре вызова. `CTE Scan` отдал четыре строки в итоговый `Sort`.

У `UNION` добавится учёт уже выданных **целых** строк. Включение глубины в проекцию меняет это равенство. Ветвление увеличивает рабочую порцию, перенос пути расширяет строку, а итоговый `Sort` требует все строки, даже если снаружи запросили только начало отсортированного списка. Не ставь такой опыт на неограниченной рекурсии. Для конечного входа сравни число проходов, объём хранимых данных и временный ввод-вывод при изменении ширины пути.

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-03) · [Документация](91-further-reading.md#sources)
