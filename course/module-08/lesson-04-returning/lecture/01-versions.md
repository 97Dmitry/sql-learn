# Старое и новое состояние

## Definitions

`RETURNING` — список выражений над фактически затронутыми строками. Для `INSERT` и `UPDATE` неуточненные поля цели берутся после действия, для `DELETE` — до. Это расширение PostgreSQL. Отчет может содержать вычисления и старое значение без повторной выборки. Результат еще не доказывает фиксацию: блок может быть отменен позднее.

## Syntax and Forms

Подготовка независимого опыта:

```sql
BEGIN;
CREATE TABLE sandbox.jobs (id int PRIMARY KEY, state text NOT NULL, cost int);
CREATE TABLE sandbox.history (id int PRIMARY KEY, state text NOT NULL, cost int);
INSERT INTO sandbox.jobs VALUES (1,'done',8),(2,'new',NULL),(3,'done',4)
RETURNING old.id AS before_id, new.id AS after_id;
```

Ожидаются три новых ключа и три пропуска старого ключа. В PG18 образы можно переименовать конструкцией `RETURNING WITH (OLD AS o, NEW AS n) ...`. После назначения псевдонимов пользуйся ими. Для проверки факта существования образа смотри на столбец `NOT NULL`: `cost` может быть неизвестна и у реальной строки.

## Core Examples

<!-- check:read -->
```sql
SELECT id, cost, coalesce(cost,0)+2 AS next_cost,
       coalesce(cost,0)+2-cost AS measured_change
FROM (VALUES (1,8),(2,NULL),(3,4)) j(id,cost) ORDER BY id;
```

```text
1 │ 8 │ 10 │ 2
2 │ ∅ │ 2 │ ∅
3 │ 4 │ 6 │ 2
```

```sql
SELECT id,cost,coalesce(cost,0)+2 FROM sandbox.jobs WHERE id<=2;
UPDATE sandbox.jobs SET cost=coalesce(cost,0)+2 WHERE id<=2
RETURNING WITH (OLD AS o, NEW AS n) n.id, o.cost AS was, n.cost AS now_cost,
                                  n.cost-o.cost AS delta;
ROLLBACK;
```

Значение строки 2 стало 2, но арифметическая разность с неизвестным прошлым осталась `NULL`. Если лаборатория требует стабильного порядка, сортируй потребляющий запрос. Порядок прямого `RETURNING` не указан; сопоставление пакета по номеру строки клиента хрупко.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-04) · [Документация](91-further-reading.md#sources)
