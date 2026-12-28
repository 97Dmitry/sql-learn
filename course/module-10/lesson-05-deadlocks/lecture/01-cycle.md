# Почему ожидание не заканчивается

## Definitions

Взаимоблокировка — ситуация, в которой участники ждут друг друга по замкнутой цепочке. При проверке сервер может разрешить некоторые зависимости переупорядочением очереди, а при неразрешимом цикле отменяет одного участника. Жертва не определяется порядком открытия окон.

## Logical Model

Пусть A держит исключительное право на 1, B — на 2. Запрос A к 2 дает A→B. Пока B может завершить блок, это ожидание без цикла. Если и B запрашивает 1, появляется B→A. В работе участвовали всего две строки; уровень изоляции не меняет сам факт несовместимости.

## Core Examples

Упрощенная диагностика, числа условны. Разверни каждую строку в ребро. `ShareLock on transaction` часто означает ожидание завершения владельца версии строки. Номер транзакции не является ни PID, ни прикладным ключом.

```text
ERROR: deadlock detected
DETAIL: Process 81 waits for ShareLock on transaction 950; blocked by process 82.
        Process 82 waits for ShareLock on transaction 949; blocked by process 81.
CONTEXT: while locking tuple (0,1) in relation "pair10"
```

<!-- check:read -->
```sql
WITH edges(waiter,holder) AS (VALUES (81,82),(82,81),(90,91))
SELECT a.waiter,a.holder,EXISTS (SELECT FROM edges b
 WHERE b.waiter=a.holder AND b.holder=a.waiter) AS reciprocal
FROM edges a ORDER BY a.waiter;
```

```text
81 │ 82 │ t
82 │ 81 │ t
90 │ 91 │ f
```

Этот тест видит только циклы длины 2. Для произвольной цепочки пригодятся рекурсивные пути из 06.04; отличай участника цикла от процесса, который лишь ждет одного из них.

## Syntax and Forms

Подготовка A на свободном имени в отдельной учебной БД. Зафиксируй оба ключа до начала. В A и B заранее проверь `SHOW lock_timeout;` и `SHOW deadlock_timeout;`: чтобы увидеть обнаружение, оставь запас времени после замыкания цикла. Команды после начала ожидания готовь заранее.

```sql
BEGIN;
CREATE TABLE sandbox.pair10(id int PRIMARY KEY);
INSERT INTO sandbox.pair10 VALUES (1),(2);
SELECT id FROM sandbox.pair10 ORDER BY id;
COMMIT;
```

```sql
-- A1 (A)
BEGIN;
SELECT id FROM sandbox.pair10 WHERE id=1 FOR UPDATE;
-- B1 (B)
BEGIN;
SELECT id FROM sandbox.pair10 WHERE id=2 FOR UPDATE;
-- A2, отправь и сразу перейди в B
SELECT id FROM sandbox.pair10 WHERE id=2 FOR UPDATE;
-- B2, пока A ждет
SELECT id FROM sandbox.pair10 WHERE id=1 FOR UPDATE;
```

Запиши SQLSTATE через `\errverbose` в окне ошибки. Ожидается `40P01` у одного и получение второй строки у другого. Оба клиента немедленно завершают свои блоки `ROLLBACK`. После отказа снимок ожиданий уже может не содержать цикла; для разбора важны шаги, первичная ошибка и строки журнала. При `55P03` вместо `40P01` проверь, успели ли обе стороны запросить второй ресурс.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-05) · [Документация](91-further-reading.md#sources)
