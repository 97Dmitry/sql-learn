# Множество удаляемых ключей

## Definitions

`DELETE FROM цель AS t [USING источник AS s] WHERE условие` выбирает строки цели, для которых условие истинно. `UNKNOWN` не проходит. Отсутствие `WHERE` опасно: для обычного `DELETE` оно означает все строки, для `USING` без условия важна еще и непустота источника. `USING` — расширение PostgreSQL.

## Syntax and Forms

Подготовка каждого опыта. Связь задана от заметки к делу. Указанное действие при удалении касается родителя. Ключ заметки уникален в своей таблице.

```sql
BEGIN;
CREATE TABLE sandbox.cases (id int PRIMARY KEY, closed boolean);
CREATE TABLE sandbox.notes (id int PRIMARY KEY, case_id int NOT NULL
    REFERENCES sandbox.cases(id) ON DELETE CASCADE);
INSERT INTO sandbox.cases VALUES (1,true),(2,false),(3,true),(4,NULL);
INSERT INTO sandbox.notes VALUES (11,1),(12,1),(21,2),(41,4);
```

## Logical Model

При инвентаризации посчитай уникальные ключи цели и отдельно строки зависимостей. Для запроса «закрытые дела, упомянутые в списке» дубли списка раздувают `JOIN`. Каскад определяется реальными связями.

## Core Examples

<!-- check:read -->
```sql
WITH cases(id,closed) AS (VALUES (1,true),(2,false),(3,true),(4,NULL)),
     incoming(id) AS (VALUES (1),(1),(2),(3),(4))
SELECT count(*) AS pairs, count(DISTINCT c.id) AS targets,
       array_agg(DISTINCT c.id ORDER BY c.id) AS keys
FROM cases c JOIN incoming i USING(id) WHERE c.closed;
```

```text
3 │ 2 │ {1,3}
```

```sql
WITH incoming(id) AS (VALUES (1),(1),(2),(3),(4))
SELECT c.id, n.id AS dependent FROM sandbox.cases c
LEFT JOIN sandbox.notes n ON n.case_id=c.id
WHERE c.closed AND c.id IN (SELECT id FROM incoming) ORDER BY 1,2;
DELETE FROM sandbox.cases c USING (VALUES (1),(1),(2),(3),(4)) i(id)
WHERE c.id=i.id AND c.closed;
SELECT id FROM sandbox.cases ORDER BY id;
SELECT id FROM sandbox.notes ORDER BY id;
ROLLBACK;
```

Прогноз: `DELETE 2`, остаются дела 2 и 4, заметки 21 и 41. В сообщении команды ты не увидишь еще двух удаленных каскадом строк. Проверяй зависимую таблицу независимо. Для отсутствующего родителя проверка внешнего ключа при вставке дала бы `23503`.

## Counterexamples and Anti-Patterns

Если убрать `ON DELETE CASCADE` из определения и оставить обычный немедленный `NO ACTION`, один защищенный ключ сорвет действие над всей партией. `ON DELETE SET NULL` на текущем `NOT NULL` также не спасет: присвоение нарушит ограничение. Сначала проверь схему, затем объясни правомерность потери данных.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-03) · [Документация](91-further-reading.md#sources)
