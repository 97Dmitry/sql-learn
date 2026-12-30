# 12. Планы и оптимизация

[К карточкам](README.md) · [Модуль](../module-12/README.md)

## Урок 01

| Раздел | Правило |
| --- | --- |
| [Стартовая и полная стоимость](../module-12/lesson-01-estimates/lecture/01-cost.md) | `cost=a..b` — стартовая и полная стоимость в условных единицах; `rows` — ожидаемое число возвращаемых строк, `width` — их средняя ширина в байтах. |
| [Статистика столбцов и селективность условий](../module-12/lesson-01-estimates/lecture/02-stats.md) | При `n_distinct < 0` оценка числа различных значений равна `−n_distinct × число строк`. `reltuples = -1` означает отсутствие оценки. |

## Урок 02

| Раздел | Правило |
| --- | --- |
| [Дерево плана и повторные выполнения узлов](../module-12/lesson-02-explain/lecture/01-tree.md) | `actual rows` и `actual time` усреднены за выполнение, `loops` — число выполнений. `never executed` означает отсутствие запуска. |
| [Буферы и время выполнения](../module-12/lesson-02-explain/lecture/02-measurements.md) | `shared hit` — попадание в общие буферы, `shared read` — запрос блока у ОС. `Buffers` включает потомков и все повторы. |

## Урок 03

| Раздел | Правило |
| --- | --- |
| [Сканирование таблицы и фильтрация строк](../module-12/lesson-03-operators/lecture/01-scans.md) | `Index Cond` — условие поиска, `Recheck Cond` — перепроверки, `Filter` — отбора найденных строк. `Heap Fetches` считает обращения к куче. |
| [Алгоритмы соединения таблиц](../module-12/lesson-03-operators/lecture/02-joins.md) | `Nested Loop` повторяет внутреннюю операцию; `Hash Join` строит таблицу в `Hash`; `Merge Join` сопоставляет упорядоченные ключи. |
| [Сортировка, группировка и окна](../module-12/lesson-03-operators/lecture/03-order.md) | `GroupAggregate` использует порядок групп, `HashAggregate` — хеширование. Оконное вычисление само по себе сохраняет строки раздела. |
| [Как планировщик выбирает порядок соединений](../module-12/lesson-03-operators/lecture/04-join-order.md) | `join_collapse_limit = 1` сохраняет вложенность явных `JOIN`, но не определяет алгоритм. |
| [Подзапрос в дереве выполнения](../module-12/lesson-03-operators/lecture/05-subplans.md) | `InitPlan` поставляет параметр; у `SubPlan` смотри `loops`. `Semi Join` сохраняет строку при наличии совпадения, `Anti Join` — при отсутствии. |
| [Удаление повторов, операции над множествами и рекурсия](../module-12/lesson-03-operators/lecture/06-set-plans.md) | `Unique` исключает соседние повторы, `HashSetOp` учитывает кратности с каждой стороны, `WorkTable Scan` читает текущую рабочую таблицу. |

## Урок 04

| Раздел | Правило |
| --- | --- |
| [Когда разбиение условия меняет ответ](../module-12/lesson-04-rewrites/lecture/01-equivalence.md) | Для безопасных повторяемых условий `P OR Q` равнозначно отбору ветвей `P` и `Q AND P IS NOT TRUE` через `UNION ALL` в контексте `WHERE`. |
| [Индексный поиск и параметры запроса](../module-12/lesson-04-rewrites/lecture/02-access.md) | `EXPLAIN (GENERIC_PLAN)` строит общий план без значения параметра и несовместим с `ANALYZE`. |

## Урок 05

| Раздел | Правило |
| --- | --- |
| [Зависимые условия в одной таблице](../module-12/lesson-05-tuning/lecture/01-multivariate.md) | `dependencies` — зависимости, `ndistinct` — число сочетаний, `mcv` — частые сочетания. После создания объекта нужен `ANALYZE`. |
| [Память сортировки и хеширования](../module-12/lesson-05-tuning/lecture/02-memory.md) | Для сортировки ориентиром служит `work_mem`, для хеш-таблицы — `work_mem × hash_mem_multiplier`. |
| [Параллельное выполнение и JIT](../module-12/lesson-05-tuning/lecture/03-parallel.md) | `Gather` собирает строки без гарантии порядка, `Gather Merge` сливает упорядоченные строки. `Workers Planned` — план, `Workers Launched` — фактический запуск. |

## Урок 06

| Раздел | Правило |
| --- | --- |
| [Порядок измерений и сравнение времени](../module-12/lesson-06-benchmark/lecture/01-protocol.md) | После отдельного прогрева A и B учебная серия состоит из пяти пар: `AB, BA, AB, BA, AB`. |
| [Расчёт комиссий подзапросом и группировкой](../module-12/lesson-06-benchmark/lecture/02-case.md) | При `m` позициях и `n` платежах внутреннее соединение только по заказу даёт `m × n` пар для этого заказа. |
| [Статистика запросов за интервал](../module-12/lesson-06-benchmark/lecture/03-workload.md) | Если учёт непрерывен и `Δcalls > 0`, среднее время за интервал равно `Δtotal_exec_time / Δcalls`. |
