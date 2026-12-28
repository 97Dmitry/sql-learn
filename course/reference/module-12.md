# 12. Планы и оптимизация

[К карточкам](README.md) · [Модуль](../module-12/README.md)

## Урок 01

- [Затраты на первую строку и на весь результат](../module-12/lesson-01-estimates/lecture/01-cost.md) — `cost=a..b rows=r width=w` — стартовая и полная стоимость, оценка числа выходных строк и средней ширины в байтах.
- [Где планировщик берет распределение](../module-12/lesson-01-estimates/lecture/02-stats.md) — `pg_stats.n_distinct < 0` кодирует долю от размера отношения со знаком минус; `pg_class.reltuples = -1` означает отсутствие оценки.

## Урок 02

- [Как читать родителя и повторный вызов](../module-12/lesson-02-explain/lecture/01-tree.md) — `actual rows` и время — средние за исполнение узла, `loops` — число исполнений, `Buffers` — накопленные обращения с учетом потомков.
- [Какие расходы попадают в измерение](../module-12/lesson-02-explain/lecture/02-measurements.md) — `shared hit` — блок уже в общих буферах, `shared read` — блок запрошен у ОС; физическое чтение устройства из этого не следует.

## Урок 03

- [Пути доступа и места фильтрации](../module-12/lesson-03-operators/lecture/01-scans.md) — `Index Cond` управляет поиском по индексу, `Filter` отбрасывает уже найденных кандидатов; `Recheck Cond` описывает условие перепроверки.
- [Как исполнитель соединяет потоки](../module-12/lesson-03-operators/lecture/02-joins.md) — `Nested Loop` повторяет поиск по внутреннему входу, `Hash Join` строит хеш-таблицу, `Merge Join` сопоставляет упорядоченные ключи.
- [Сортировка, группировка и окна](../module-12/lesson-03-operators/lecture/03-order.md) — `GroupAggregate` опирается на порядок групп, `HashAggregate` — на хеширование, `WindowAgg` сохраняет строки входа окна.
- [Как планировщик выбирает порядок соединений](../module-12/lesson-03-operators/lecture/04-join-order.md) — `join_collapse_limit = 1` сохраняет вложенность явных `JOIN`, алгоритм остаётся на выбор планировщика.
- [Подзапрос в дереве выполнения](../module-12/lesson-03-operators/lecture/05-subplans.md) — `InitPlan` даёт параметр, `SubPlan` проверяй по `loops`; `Semi Join` сохраняет прошедшую строку один раз, `Anti Join` — строку без совпадений.
- [Повторы, множества и рабочая таблица](../module-12/lesson-03-operators/lecture/06-set-plans.md) — `Unique` убирает соседние повторы, `HashSetOp` учитывает стороны входа, `WorkTable Scan` читает текущую порцию рекурсии.

## Урок 04

- [Когда разбиение условия меняет ответ](../module-12/lesson-04-rewrites/lecture/01-equivalence.md) — Для чистых предикатов `P OR Q` непересекающиеся ветви — `P` и `Q AND P IS NOT TRUE`; объединение сохраняет повторы через `UNION ALL`.
- [Сравнимые выражения и известность значения](../module-12/lesson-04-rewrites/lecture/02-access.md) — При `EXPLAIN (GENERIC_PLAN)` план строится без значения параметра; опция несовместима с `ANALYZE`.

## Урок 05

- [Зависимые условия в одной таблице](../module-12/lesson-05-tuning/lecture/01-multivariate.md) — `dependencies` описывает зависимости значений, `ndistinct` — число комбинаций, `mcv` — частые сочетания. После `CREATE STATISTICS` нужен сбор через `ANALYZE`.
- [Где заканчивается оперативная память](../module-12/lesson-05-tuning/lecture/02-memory.md) — `work_mem` — ориентир для одной операции; лимит хеш-таблицы рассчитывается с учетом `hash_mem_multiplier`.
- [Рабочие процессы и компиляция](../module-12/lesson-05-tuning/lecture/03-parallel.md) — `Gather` собирает потоки без обещания порядка, `Gather Merge` сливает уже упорядоченные; сравни `Workers Planned` и `Workers Launched`.

## Урок 06

- [Протокол воспроизводимого сравнения](../module-12/lesson-06-benchmark/lecture/01-protocol.md) — Сначала подтверждают результат и условия опыта, затем сравнивают распределение времени и работу, включая цену дополнительного хранения.
- [Сравнение в масштабе одной и многих строк](../module-12/lesson-06-benchmark/lecture/02-case.md) — Перед сравнением независимых фактов проверь, совпадает ли ключ результата с единицей, на которой определена каждая сумма.
- [Один запрос и суммарная нагрузка](../module-12/lesson-06-benchmark/lecture/03-workload.md) — Среднее время за интервал получают как `Δtotal_exec_time / Δcalls` при непрерывных счетчиках и положительном приросте вызовов.
