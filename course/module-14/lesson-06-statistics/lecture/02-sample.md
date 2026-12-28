# Выборка, целевая детализация и цена

## Logical Model

В `pg_stats` видна статистика доступных колонок: `null_frac`, `n_distinct`, `most_common_vals`, `most_common_freqs`, `histogram_bounds`, `correlation`. `n_distinct<0` — доля со знаком минус от оценки числа строк, `-1` соответствует числу различных значений порядка числа строк. Частоты MCV отсчитываются от всех строк, гистограмма описывает остаток без NULL и MCV. `correlation` — связь порядка значений с физическим расположением, не зависимость двух колонок.

```sql
SELECT attname, inherited, null_frac, n_distinct, most_common_vals, most_common_freqs,
       histogram_bounds, correlation
FROM pg_stats WHERE schemaname='academy' AND tablename='orders' AND attname='order_status';
```

## Core Examples

<!-- check:read -->
```sql
SELECT order_status, count(*) AS actual_n,
       round(count(*)::numeric/sum(count(*)) OVER (),4) AS actual_fraction
FROM orders GROUP BY order_status ORDER BY actual_n DESC,order_status;
```

```text
delivered │ 7 │ 0.3684
paid │ 5 │ 0.2632
new │ 3 │ 0.1579
cancelled │ 2 │ 0.1053
processing │ 1 │ 0.0526
returned │ 1 │ 0.0526
```

В одном свежем экземпляре курса запрос `pg_stats` вернул пустой набор при 19 заказах. После автоматического обслуживания результат может измениться. Сохрани `EXPLAIN (ANALYZE, TIMING OFF)` безопасной выборки с одним статусом до и после, сравни `rows` одного и того же логического отбора, проверь `loops` и отсутствие ранней остановки.

## Advanced Notes

При большом числе различных значений `ALTER TABLE sandbox.events ALTER COLUMN account_id SET STATISTICS 300` и новый ANALYZE могут увеличить детализацию. Цель `-1` возвращает наследование `default_statistics_target`, `0` выключает сбор по столбцу. Прежнюю цель проверь в `pg_attribute.attstattarget` (в PG18 отсутствие индивидуальной настройки допускает NULL). Слишком высокая цель увеличивает цену чтения выборки, место и время планирования. Для зависимости двух признаков чаще нужна совместная статистика из 12.05.

## Hidden Pitfalls

У больших таблиц случайная выборка означает нормальный разброс. Если ошибка сохраняется, проверь выражение предиката, тип параметра, generic plan и соответствие объекта статистики. Для временных таблиц автоанализ не поможет: другой процесс не обслуживает их. Автоматический анализ отдельных секций также не обслуживает пустой родительский объект как совокупность; после существенной смены распределения нужен отдельный план анализа родителя.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-06) · [Документация](91-further-reading.md#sources)
