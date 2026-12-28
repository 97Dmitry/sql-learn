# Ключ конфликта и кандидат на вставку

## Definitions

Арбитр — индекс или ограничение, по которому определяется конфликт. `ON CONFLICT (code)` позволяет найти подходящий уникальный индекс по ключу. Другой способ — `ON CONFLICT ON CONSTRAINT имя`. `DO NOTHING` допустим и без цели: пропускает конфликты по всем применимым арбитрам. Это не универсальный перехватчик ошибок `CHECK`, `NOT NULL`, преобразований или любого другого ограничения.

## Syntax and Forms

Подготовка независимых опытов:

```sql
BEGIN;
CREATE TABLE sandbox.feed (code text PRIMARY KEY, rev int NOT NULL,
    qty int NOT NULL CHECK (qty>=0), live boolean NOT NULL DEFAULT true);
INSERT INTO sandbox.feed (code,rev,qty) VALUES ('a',2,8),('b',4,9),('c',1,3);
```

## Logical Model

Сначала строится кандидат (в том числе вычисляются умолчания и учитываются `BEFORE INSERT` триггеры). При конфликте для `DO UPDATE` PostgreSQL блокирует целевую строку и затем проверяет условие обновления. Если оно ложно, строка может быть заблокирована, но в выход не войдет. Справедлива только явно согласованная политика: здесь равная ревизия допустима лишь при том же содержимом.

## Core Examples

<!-- check:read -->
```sql
WITH incoming(code,rev,qty) AS (VALUES ('a',3,7),('b',3,8),('d',1,9)),
     dest(code,rev) AS (VALUES ('a',2),('b',4),('c',1))
SELECT i.code, d.rev, i.rev, CASE WHEN d.code IS NULL THEN 'insert'
       WHEN i.rev>d.rev THEN 'replace' ELSE 'skip' END AS decision
FROM incoming i LEFT JOIN dest d USING(code) ORDER BY 1;
```

```text
a │ 2 │ 3 │ replace
b │ 4 │ 3 │ skip
d │ ∅ │ 1 │ insert
```

```sql
-- Сначала повтори прогноз на sandbox.feed и проверь уникальность входа.
INSERT INTO sandbox.feed AS f(code,rev,qty) VALUES ('a',3,7),('b',3,8),('d',1,9)
ON CONFLICT (code) DO UPDATE
SET rev=excluded.rev, qty=excluded.qty
WHERE f.rev<excluded.rev
RETURNING code, old.rev AS was, new.rev AS became;
SELECT code,rev,qty FROM sandbox.feed ORDER BY code;
ROLLBACK;
```

Ожидаются два действия: `a: 2→3`, `d: NULL→1`. Простое `DO NOTHING` потеряло бы исправление `a`. При безопасном повторе этого набора уже нет действий. Вариант `SET qty=f.qty+excluded.qty` суммирует сообщения и при повторе удвоит вклад.

## Counterexamples and Anti-Patterns

Два кандидата на один ключ могут привести к повторному изменению одной цели в `DO UPDATE` и ошибке `21000`. Дедупликация должна предшествовать записи. Сначала найди несовместимые полезные данные одной версии, затем выбирай победителя из согласованных. Произвольный номер физической строки обоснованием не служит.

## Advanced Notes

Применимы только немедленные арбитры; ограничение исключения не годится для `DO UPDATE`. Условие **до** `DO` помогает подобрать, например, частичный уникальный индекс; условие **после** `SET` отбирает обновляемые строки. Для чтения старых значений могут понадобиться и права `SELECT`. Если `code` лишь `UNIQUE` и допускает несколько `NULL`, то умолчание уникальности может вообще не признать два пропуска конфликтом.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-05) · [Документация](91-further-reading.md#sources)
