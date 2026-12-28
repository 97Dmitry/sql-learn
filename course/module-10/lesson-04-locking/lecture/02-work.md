# Ожидание, пропуск и аренда

Подготовка A в свободном объекте. Приоритет тем выше, чем больше число; среди равных первым идет меньший ключ.

```sql
BEGIN;
CREATE TABLE sandbox.jobs10(
  id int PRIMARY KEY, priority int NOT NULL, state text NOT NULL,
  owner_id text, generation int NOT NULL DEFAULT 0, until_at timestamptz
);
INSERT INTO sandbox.jobs10(id,priority,state) VALUES (1,9,'ready'),(2,9,'ready'),(3,1,'ready');
SELECT id,state FROM sandbox.jobs10 ORDER BY id;
COMMIT;
```

В A открой блок, прочти `SELECT id FROM sandbox.jobs10 WHERE id=1 FOR UPDATE;`. В B в своем блоке попробуй `SELECT id FROM sandbox.jobs10 WHERE id=1 FOR SHARE NOWAIT;` — ожидается `55P03`. Запиши и откати B. В новом блоке B после проверки входа выполни выдачу, пока A еще держит 1.

```sql
WITH candidate AS (
  SELECT id FROM sandbox.jobs10 WHERE state='ready'
  ORDER BY priority DESC,id LIMIT 1 FOR UPDATE SKIP LOCKED
)
UPDATE sandbox.jobs10 AS j
SET state='running', owner_id='B', generation=j.generation+1,
    until_at=statement_timestamp()+interval '5 minutes'
FROM candidate AS c WHERE j.id=c.id
RETURNING j.id,j.owner_id,j.generation,j.until_at;
```

Ожидается 2, B, 1 и срок. Проверь и откати B, затем A. Для реальной выдачи результат можно передавать обработчику только после подтвержденной фиксации. Долгую работу выполняют вне блока; подтверждение должно сравнить ключ, владельца и поколение, проверить допустимое состояние и правило срока. При повторной выдаче наращивают поколение: запоздалое подтверждение старой аренды не должно закрыть новую. Внешний получатель также должен уметь отвергнуть дубликат.

## Advanced Notes

При RC сортировка может предшествовать ожиданию, а сортировочное значение за это время измениться. `OFFSET` может блокировать и пропущенные строки. Внешняя оговорка `FOR UPDATE` не распространяется автоматически на запрос внутри `WITH`; ставь ее там, где читаются кандидаты.

## Hidden Pitfalls

Пустая выдача не доказывает пустоту очереди. Занятые задания могут систематически пропускаться; проверяй возраст самого старого готового, число просроченных аренд и лимит попыток. `WHERE` с пустым результатом не запирает отсутствующий ключ строковой блокировкой.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-04) · [Документация](91-further-reading.md#sources)
