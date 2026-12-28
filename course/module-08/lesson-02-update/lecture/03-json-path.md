# Запись по пути в документе

## Logical Model

В [02.07](../../../module-02/lesson-07-json/lecture/02-containment.md#как-собрать-новое-значение-по-пути) `jsonb_set` вернул значение выражения. Теперь от него зависят **два решения**: какие строки допускается обновить и какой документ сохранить. Установим числовое поле `view.rows` в 20. Договор: родитель `view` уже существует и является объектом. Отсутствующий ключ `rows` можно создать; имеющееся значение, включая JSON `null`, можно заменить. Неизвестный документ и неподходящую форму родителя пропускаем.

## Core Examples

Различай отсутствие пути, SQL-`NULL` и известное значение JSON `null`. Оператор `#>` извлекает JSON; `#>>` при переводе в текст скрыл бы различие между отсутствием ключа и JSON `null`.

<!-- check:read -->
```sql
SELECT id, jsonb_typeof(doc->'view'), doc #> '{view,rows}',
       jsonb_set(doc, '{view,rows}', '20', true) IS DISTINCT FROM doc
FROM (VALUES (1,'{"view":{"rows":10}}'::jsonb), (2,'{"view":{}}'),
             (3,'{}'), (4,'{"view":{"rows":20}}'),
             (5,'{"view":{"rows":null}}'), (6,NULL)
     ) AS v(id,doc)
ORDER BY id;
```

```text
1 │ object │ 10 │ t
2 │ object │ ∅ │ t
3 │ ∅ │ ∅ │ f
4 │ object │ 20 │ f
5 │ object │ null │ t
6 │ ∅ │ ∅ │ f
```

Для строки 3 разрешение создать последний ключ не создаёт `view`. У строки 4 совпадает значение. У строки 6 оба операнда сравнения — SQL-`NULL`. Три одинаковых флага имеют разные причины. Прогноз выше рассчитан на показанные формы входа. У массива `view` слово `rows` не будет корректным индексом.

### Опыт в собственной схеме

Открой на [лабораторном стенде](../../../labs/README.md) сеанс без активной транзакции. Убедись, что имя `sandbox.display_pref` свободно. Если таблица уже есть, выбери другое имя и замени его во всех командах опыта. Выполняй команды по шагам.

```sql
BEGIN;
CREATE TABLE sandbox.display_pref (id integer PRIMARY KEY, doc jsonb);
INSERT INTO sandbox.display_pref VALUES
    (1,'{"view":{"rows":10,"theme":"dark"}}'), (2,'{"view":{}}'),
    (3,'{}'), (4,'{"view":{"rows":20}}'), (5,'{"view":{"rows":null}}'),
    (6,NULL), (7,'{"view":[]}'), (8,'{"view":{"rows":"20"}}');

SELECT id, doc #> '{view,rows}' AS before_value
FROM sandbox.display_pref
WHERE jsonb_typeof(doc->'view') = 'object'
  AND doc #> '{view,rows}' IS DISTINCT FROM '20'::jsonb
ORDER BY id;

UPDATE sandbox.display_pref
SET doc = jsonb_set(doc, '{view,rows}', '20'::jsonb, true)
WHERE jsonb_typeof(doc->'view') = 'object'
  AND doc #> '{view,rows}' IS DISTINCT FROM '20'::jsonb;

SELECT id, doc FROM sandbox.display_pref ORDER BY id;
ROLLBACK;
```

Прогноз: ключи 1, 2, 5 и 8. Проверь `UPDATE 4`, сохранение `theme`, различие строки `"20"` и числа `20`. Повтори только `UPDATE` **до** отката: ожидается `UPDATE 0`. Без второго предиката повтор обработал бы все строки с родителем-объектом, даже при прежнем результате. В фильтре безопасно извлекаем значение по пути; вычисление `jsonb_set` оставлено в `SET` для прошедших отбор строк. Полагаться на вычисление частей `AND` слева направо нельзя.

## Hidden Pitfalls

`'null'::jsonb` записывает JSON `null`. С SQL-`NULL` вместо нового значения обычный `jsonb_set` вернёт SQL-`NULL` для **всего** документа. Если отсутствие параметра означает «удалить ключ», у PostgreSQL есть явная политика:

<!-- check:read -->
```sql
SELECT jsonb_set('{"view":{}}', '{view,rows}', NULL::jsonb),
       jsonb_set_lax('{"view":{"rows":5}}', '{view,rows}', NULL, true, 'delete_key');
```

```text
∅ │ {"view": {}}
```

Если новое значение отлично от SQL-`NULL`, `jsonb_set_lax` ведёт себя как `jsonb_set`. Это относится и к `'0'::jsonb`, и к `'null'::jsonb`. Для SQL-`NULL` выбор включает `use_json_null` (умолчание), `delete_key`, `return_target` и `raise_exception`. Параметр `false` на месте `create_if_missing` запрещает создание последнего отсутствующего компонента.

Изменение одного ключа всё равно обновляет строку. Даже при правке разных путей второй редактор может ждать первого. Отправка клиентом старой копии документа с правкой способна затереть чужое поле. Если изменение разрешено только при прежней версии, задай проверку версии в самой команде и проверяй число обновлений. В [опыте с двумя редакторами](../../../module-10/lesson-03-isolation/lecture/03-recheck.md#версия-строки-и-её-история) видно, почему предварительного `SELECT` для этого мало.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-02) · [Документация](91-further-reading.md#sources)
