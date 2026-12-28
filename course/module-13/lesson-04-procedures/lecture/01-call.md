# Вызов и результат процедуры

## Definitions

Процедура описывает действие. Она не имеет `RETURNS`, не является источником для `FROM` и не используется в арифметическом выражении. Функция может изменять данные, если допускают контекст, атрибуты и права, но не завершает текущую транзакцию.

## Syntax and Forms

На уровне SQL в PostgreSQL 18 в `CALL` для чистого выходного параметра без умолчания указывают аргумент, обычно `NULL`; он не вычисляется. `INOUT` передает значение в обе стороны. В PL/pgSQL выходы связываются с переменными. Вызывающей роли нужно право `EXECUTE`.

```sql
BEGIN;
CREATE TABLE sandbox.jobs(id int PRIMARY KEY, done boolean NOT NULL);
INSERT INTO sandbox.jobs VALUES (1,false),(2,true),(3,false);
CREATE PROCEDURE sandbox.finish(p_hi int, OUT changed bigint)
LANGUAGE plpgsql AS $job$
BEGIN
  UPDATE sandbox.jobs SET done=true WHERE id<=p_hi AND NOT done;
  GET DIAGNOSTICS changed = ROW_COUNT;
END;
$job$;
SELECT id,done FROM sandbox.jobs ORDER BY id;
CALL sandbox.finish(2, NULL);
CALL sandbox.finish(2, NULL);
SELECT id,done FROM sandbox.jobs ORDER BY id;
ROLLBACK;
```

## Logical Model

Условие проверяется по текущей версии строки. На одном клиенте без посторонней записи первый вызов возвращает 1, второй — 0. Состояние после повторного применения то же: это идемпотентность по конечным данным. Метрики ответа различаются. Не распространяй вывод на письма и внешние списания.

## Core Examples

<!-- check:read -->
```sql
SELECT id,done, id<=2 AND NOT done AS picked, done OR id<=2 AS final_state
FROM (VALUES (1,false),(2,true),(3,false)) j(id,done) ORDER BY id;
```

```text
1 │ f │ t │ t
2 │ t │ f │ t
3 │ f │ f │ f
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-04) · [Документация](91-further-reading.md#sources)
