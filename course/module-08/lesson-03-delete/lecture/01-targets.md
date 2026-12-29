# Удаление строк по условию и внешние ключи

`DELETE FROM таблица AS t WHERE условие` удаляет строки, для которых условие истинно. При `FALSE` или `UNKNOWN` строка остаётся. Без `WHERE` команда удалит все строки таблицы.

В PostgreSQL можно добавить `USING источник AS s` перед `WHERE`. Тогда для удаления строки `t` достаточно хотя бы одной пары `t, s`, удовлетворяющей условию. Если забыть условие связи, одна строка источника может дать совпадение со всей таблицей. При пустом источнике таких пар не будет даже без `WHERE`.

## Как удаление дела влияет на заметки

Проверь, что имена `sandbox.cases` и `sandbox.notes` свободны. Перед каждым опытом создай обе таблицы заново. У каждой заметки свой уникальный `id`, а `case_id` ссылается на дело. По правилу `ON DELETE CASCADE` при удалении дела PostgreSQL удалит и его заметки. Удаление заметки само по себе на дело не влияет.

```sql
BEGIN;
CREATE TABLE sandbox.cases (id int PRIMARY KEY, closed boolean);
CREATE TABLE sandbox.notes (id int PRIMARY KEY, case_id int NOT NULL
    REFERENCES sandbox.cases(id) ON DELETE CASCADE);
INSERT INTO sandbox.cases VALUES (1,true),(2,false),(3,true),(4,NULL);
INSERT INTO sandbox.notes VALUES (11,1),(12,1),(21,2),(41,4);
```

Удалим закрытые дела, номера которых есть в списке `1,1,2,3,4`. Соединение даст для дела 1 две пары, хотя удалить его можно лишь один раз. Сначала посчитаем пары и разные номера подходящих дел.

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

Из трёх совпадений два относятся к делу 1, одно к делу 3. Дело 2 открыто, а для дела 4 статус неизвестен. Теперь проверь зависимые заметки. В первом запросе ниже условие `IN` проверяет только наличие номера в списке. Поэтому каждая заметка дела 1 попадёт в результат один раз, хотя номер дела в списке повторяется.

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

В предварительной выборке `LEFT JOIN` показывает заметки 11 и 12 для дела 1 и `NULL` вместо номера заметки для дела 3. Здесь тоже три строки, но по другой причине: у первого дела две заметки, а второе попало в результат даже без заметок.

Команда сообщит `DELETE 2`. Она считает только удалённые дела. В `cases` останутся 2 и 4, в `notes` останутся 21 и 41. Сверь обе таблицы до отката: по числу `2` в сообщении нельзя узнать, сколько заметок удалено каскадом. Попытка добавить заметку к несуществующему делу нарушила бы внешний ключ (`23503`).

## Когда внешний ключ запрещает удаление

Если при создании таблицы опустить `ON DELETE CASCADE`, по умолчанию действует `NO ACTION` с немедленной проверкой. Заметки 11 и 12 продолжали бы ссылаться на удалённое дело 1. Из-за этого вся команда завершится ошибкой, и дело 3 тоже останется. Вариант `ON DELETE SET NULL` несовместим с требованием `case_id NOT NULL` при попытке обнулить ссылку. Перед удалением выясни, как задан внешний ключ и можно ли по условиям задачи терять заметки.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-03) · [Документация](91-further-reading.md#источники)
