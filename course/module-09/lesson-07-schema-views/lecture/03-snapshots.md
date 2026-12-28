# Когда отчет устаревает

## Definitions

`MATERIALIZED VIEW` хранит строки на момент выполнения определяющего запроса. Запись в источник их не поддерживает. `WITH NO DATA` оставляет объект непригодным для чтения до заполнения; это отличается от заполненного результата с нулем строк.

```sql
BEGIN;
CREATE TABLE sandbox.count_input (grp int NOT NULL);
INSERT INTO sandbox.count_input VALUES (1),(1),(2);
CREATE MATERIALIZED VIEW sandbox.by_group AS
    SELECT grp,count(*) AS n FROM sandbox.count_input GROUP BY grp WITH NO DATA;
REFRESH MATERIALIZED VIEW sandbox.by_group;
CREATE UNIQUE INDEX by_group_key ON sandbox.by_group(grp);
INSERT INTO sandbox.count_input VALUES (1);
SELECT grp,n FROM sandbox.by_group ORDER BY grp;
REFRESH MATERIALIZED VIEW CONCURRENTLY sandbox.by_group;
SELECT grp,n FROM sandbox.by_group ORDER BY grp;
ROLLBACK;
```

## Logical Model

Ожидается сначала `(1,2),(2,1)`, затем `(1,3),(2,1)`. Для воспроизведения расхождения достаточно сравнить два набора в рамках одной команды. Ниже вход моделирует старый отчет и текущую агрегацию, включая новый ключ. В общем случае нужна проверка в обе стороны.

## Core Examples

<!-- check:read -->
```sql
WITH old(k,n) AS (VALUES (1,2),(2,1)), fresh(k,n) AS (VALUES (1,3),(3,1))
SELECT k,old.n AS stored,fresh.n AS current_n
FROM old FULL JOIN fresh USING(k)
WHERE old.n IS DISTINCT FROM fresh.n ORDER BY k;
```

```text
1 │ 2 │ 3
2 │ 1 │ ∅
3 │ ∅ │ 1
```

## Advanced Notes

`REFRESH` повторно исполняет определение, это не встроенный инкрементальный учет дельты. Обычный вариант может перекрывать читателей; `CONCURRENTLY` оставляет им доступ, требует ресурсов и не совмещается с `WITH NO DATA`. Частичного уникального индекса или индекса на выражении недостаточно. В PostgreSQL 18 нужна привилегия `MAINTAIN` на материализованном представлении. Внутри обновления путь поиска временно меняется на `pg_catalog, pg_temp`.

## Hidden Pitfalls

Фиксируй момент снимка или верхнюю границу охваченных данных отдельно от времени окончания обновления. Нулевое число строк не подтверждает свежесть. После обновления порядок не гарантирован даже при `ORDER BY` в определении: сортируй непосредственно в отчете.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-07) · [Документация](91-further-reading.md#sources)
