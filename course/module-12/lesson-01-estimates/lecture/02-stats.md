# Где планировщик берет распределение

## Definitions

Селективность условия — доля входа, проходящая его. Каталог `pg_class` хранит приблизительные `relpages`, `reltuples`: планировщик может масштабировать оценку по фактическому размеру файла. `ANALYZE` собирает статистику столбцов в `pg_statistic`, для обычной роли используй `pg_stats`, ограниченное правами на данные. Обновление статистики выполняет владелец на своем объекте; результаты выборочного анализа меняются.

```sql
SELECT relname, relpages, reltuples
FROM pg_class WHERE oid = 'academy.orders'::regclass;
SELECT attname, null_frac, n_distinct, most_common_vals, most_common_freqs,
       histogram_bounds, correlation
FROM pg_stats WHERE schemaname='academy' AND tablename='orders'
ORDER BY attname;
```

На одном свежем экземпляре в `pg_class` для `orders` было 8 расчетных строк, хотя фактическое число ниже другое. Пустая выдача `pg_stats` возможна даже на непустой таблице. Проверь схему, права и сведения о последнем анализе; не придумывай частоты.

## Core Examples

<!-- check:read -->
```sql
SELECT count(*) AS total, count(DISTINCT user_id) AS buyers,
       count(*) FILTER (WHERE user_id=1) AS first_buyer,
       count(*)-count(discount_id) AS no_discount
FROM academy.orders;
```

```text
31 │ 13 │ 5 │ 20
```

## Logical Model

Значения `most_common_vals` и частоты `most_common_freqs` соответствуют по позиции. Для равенства известной константе из списка умножь ее частоту на оценку числа строк. Для прочих значений грубо раздели остаток массы после вычета `null_frac` и частых значений на число остальных различных значений. Пусть 10 000 строк, 10% пропусков, две частоты 0.5 и 0.2, всего 12 различных непустых значений. Для одного редкого — примерно 200 строк. Гистограмма оставшегося распределения помогает для неравенств: интервалы близки по массе, а не обязательно по ширине.

## Hidden Pitfalls

`correlation` в этом представлении связывает порядок значений одного столбца с физическим порядком строк. Два разных столбца она не сравнивает. В [нагрузочном наборе](../../../module-08/lesson-07-data-generator/lecture/03-contract.md) `state` определяет `channel`. Модель независимости даст 0.8 × 0.8 для `ok` и `web` вместе; истинная доля — 0.8. Произведение для несовместимых значений даже положительно.

<!-- check:read -->
```sql
WITH freq(state, channel, n) AS (VALUES ('ok','web',80),('pending','app',19),('failed','app',1))
SELECT sum(n) FILTER (WHERE state='ok' AND channel='web') AS both,
       count(*) FILTER (WHERE state='failed' AND channel='web') AS impossible_pairs
FROM freq;
```

```text
80 │ 0
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-12.md#урок-01) · [Документация](91-further-reading.md#sources)
