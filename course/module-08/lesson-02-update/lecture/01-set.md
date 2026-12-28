# Одновременное присваивание

## Definitions

`UPDATE` изменяет каждую выбранную строку. Список `SET` описывает новый кортеж. Столбцы без присваивания сохраняют значения, за исключением механизмов вроде вычисляемых столбцов и триггеров. Подготовка к независимым опытам урока:

```sql
BEGIN;
CREATE TABLE sandbox.stock (id bigint PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0),
                            reserved int NOT NULL DEFAULT 0, memo text);
INSERT INTO sandbox.stock (id,qty,reserved,memo)
VALUES (1,10,3,'a'), (2,6,2,'b'), (3,5,0,'c'), (4,0,0,NULL);
```

## Syntax and Forms

`UPDATE sandbox.stock AS s SET qty = s.qty - s.reserved, reserved = DEFAULT WHERE …`. Псевдоним скрывает исходное имя. `SET s.qty = ...` здесь ошибка. Допустимо `SET (qty,reserved) = (reserved,qty)`; обе ссылки относятся к состоянию перед изменением. Без `WHERE` выбраны все строки таблицы.

## Core Examples

Предварительное чтение должно проверять выражения, включая границу, на которой целевая проверка запретила бы запись. Для примера ниже отдели прогноз от фактической сверки.

<!-- check:read -->
```sql
SELECT id, qty AS was, qty-reserved AS left_qty, 0 AS new_reserved
FROM (VALUES (1,10,3),(2,6,2),(3,5,0),(4,0,0)) AS s(id,qty,reserved)
WHERE reserved>0 ORDER BY id;
```

```text
1 │ 10 │ 7 │ 0
2 │ 6 │ 4 │ 0
```

```sql
SELECT id,qty,qty-reserved AS next_qty,reserved FROM sandbox.stock WHERE reserved>0;
UPDATE sandbox.stock SET reserved=DEFAULT, qty=qty-reserved WHERE reserved>0;
SELECT id,qty,reserved FROM sandbox.stock ORDER BY id;
ROLLBACK;
```

У первых двух строк останется 7 и 4. Перестановка присваиваний этого не изменит. Команда `UPDATE 2` сообщает число обработанных обновлением строк, включая присвоение того же значения. Если нужно исключить такие действия, укажи `IS DISTINCT FROM`, учитывая `NULL`. Даже визуально «нулевое» обновление обычно создает новую версию.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-02) · [Документация](91-further-reading.md#sources)
