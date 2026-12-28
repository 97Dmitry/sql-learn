# Ключ и граница секции

## Definitions

У декларативно секционированной таблицы родитель задает структуру и маршрутизацию, данные живут в конечных секциях. Строка должна попасть ровно в одну из них. `RANGE` задает упорядоченные диапазоны, `LIST` — наборы значений одного ключа, `HASH` — остаток от внутреннего хеша по модулю. Секция может в свою очередь быть разбита на секции.

## Syntax and Forms

Опыт ученика только на [изолированной копии](../../../labs/README.md), имена `readings`, `r_jan`, `r_feb` свободны. Время границ однозначно задано в UTC. Оставь блок открытым только для следующих двух проверок.

```sql
BEGIN;
CREATE TABLE sandbox.readings (
    seen_at timestamptz NOT NULL, device_id int NOT NULL, reading numeric,
    PRIMARY KEY (seen_at,device_id)
) PARTITION BY RANGE (seen_at);
CREATE TABLE sandbox.r_jan PARTITION OF sandbox.readings
    FOR VALUES FROM ('2024-01-01 00:00+00') TO ('2024-02-01 00:00+00');
CREATE TABLE sandbox.r_feb PARTITION OF sandbox.readings
    FOR VALUES FROM ('2024-02-01 00:00+00') TO ('2024-03-01 00:00+00');
INSERT INTO sandbox.readings(seen_at,device_id,reading) VALUES
    ('2024-01-31 23:59+00',8,9), ('2024-02-01 00:00+00',8,10);
SELECT tableoid::regclass AS leaf, seen_at, device_id
FROM sandbox.readings ORDER BY seen_at, device_id;
```

## Logical Model

Устройство 8 должно встретиться в обеих секциях в разные моменты. Граница февраля принадлежит только февралю. У такой схемы разрешена одна запись устройства в один момент; нет гарантии уникальности `device_id` отдельно. Строка марта без секции вызвала бы ошибку маршрутизации. Смена ключа при `UPDATE` может переместить строку между секциями с семантикой удаления и вставки, включая возможный конфликт с конкурентным изменением.

## Core Examples

<!-- check:read -->
```sql
SELECT date_trunc('month', created_at AT TIME ZONE 'UTC')::date AS start_utc,
       count(*) AS orders FROM orders GROUP BY 1 ORDER BY 1;
```

```text
2024-02-01 │ 2
2024-03-01 │ 11
2024-04-01 │ 6
```

## Counterexamples and Anti-Patterns

`FROM (1,10) TO (3,20)` допускает `(2,999)` и `(3,0)`; нельзя трактовать это как прямоугольник независимых диапазонов. Для `RANGE` пропуск не попадает в обычный интервал; `LIST` допускает явное значение `NULL`. У `RANGE` и `LIST` может быть одна секция `DEFAULT` для прочих значений. У `HASH` нет `DEFAULT`. Остаток `id % 4` в общем случае не определяет секцию хеширования.

```text
PARTITION BY LIST (region)    → FOR VALUES IN ('east','west')
PARTITION BY HASH (device_id) → FOR VALUES WITH (MODULUS 4, REMAINDER 2)
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-15.md#урок-05) · [Документация](91-further-reading.md#sources)
