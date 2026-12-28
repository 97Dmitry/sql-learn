# Пути, последовательности и число строк

## Syntax and Forms

Путь SQL/JSON начинается с `$`. В `$.items[*] ? (@.price >= $limit).sku` квадратные скобки разворачивают массив, фильтр проверяет текущий элемент `@`, а `$limit` берется из объекта переменных. Передавай значения через `vars`, не встраивай внешние строки в язык пути. `lax` по умолчанию адаптирует некоторые формы и подавляет структурные ошибки. `strict` требует соответствующей структуры.

## Core Examples

<!-- check:read -->
```sql
SELECT jsonb_path_query_array(doc, 'strict $.items[*] ? (@.price >= $limit).sku',
                              '{"limit":10}') AS matches,
       doc @? '$.items[*] ? (@.price > 99)' AS expensive,
       doc @@ 'exists($.items[*] ? (@.price == 9))' AS has_nine
FROM (VALUES ('{"items":[{"sku":"a","price":9},{"sku":"b","price":10}]}'::jsonb)) AS v(doc);
```

```text
["b"] │ f │ t
```

<!-- check:read -->
```sql
SELECT n, value
FROM jsonb_path_query('{"a":[1,5,4,1]}','$.a[*] ? (@ > 2)')
     WITH ORDINALITY AS hit(value,n) ORDER BY n;
```

```text
1 │ 5
2 │ 4
```

`WITH ORDINALITY` нумерует **выданные** значения с единицы, исходный индекс теряется при фильтрации. `jsonb_array_elements` и `jsonb_array_elements_text` раскрывают один массив; неправильная форма может дать ошибку. `jsonb_each` раскрывает объект в пары `key, value`. У пустого контейнера — ноль строк. Для формы «строка на документ» иногда достаточно `jsonb_array_length`, если заранее установлено, что это массив.

## Hidden Pitfalls

`@?` спрашивает, выдал ли путь хотя бы один элемент, даже если это логическое `false`. `@@` трактует результат как предикат, при неподходящем результате возможен SQL-`NULL`. Оба оператора подавляют ряд ошибок структуры, типов, чисел и времени, поэтому сами по себе не валидируют схему. В PostgreSQL 18 есть и стандартные `JSON_EXISTS`, `JSON_VALUE`, `JSON_QUERY`, `JSON_TABLE` с явным контрактом обработки. `JSON_VALUE` рассчитан на один скаляр.

<!-- check:read -->
```sql
SELECT json_value('{"k":12}'::jsonb, '$.k' RETURNING integer NULL ON ERROR) AS n,
       json_value('{}'::jsonb, '$.k' RETURNING integer DEFAULT 0 ON EMPTY) AS fallback;
```

```text
12 │ 0
```

## Разворачивание объекта и проверка условия

`jsonb_object_keys(doc)` возвращает по строке на ключ верхнего уровня объекта. `jsonb_each_text(doc)` добавляет значение в виде текста. Ключи вложенных объектов сами по себе в выдачу не попадают. У пустого объекта нет строк, а передача массива вместо объекта вызовет ошибку.

<!-- check:read -->
```sql
SELECT key, value, value IS NULL AS missing
FROM jsonb_each_text('{"n":5,"t":"5","x":null}') ORDER BY key COLLATE "C";
```

```text
n │ 5 │ f
t │ 5 │ f
x │ ∅ │ t
```

Строка `x` существует, несмотря на SQL `NULL` во втором столбце. Если важно сохранить исходный тип, используй `jsonb_each`. Сортировка явно задана — у ключей JSON-объекта нет порядка для отчета.

`jsonpath` — тип выражения пути. `jsonb_path_exists` проверяет, выдал ли путь хотя бы один элемент. `jsonb_path_match` нужен для пути-предиката с единственным логическим результатом. `jsonb_path_query_first` возвращает первый элемент или SQL `NULL`, если элементов нет.

<!-- check:read -->
```sql
SELECT jsonb_path_exists(j, '$.n ? (@ > 3)'), jsonb_path_exists(j, '$.n > 3'),
       jsonb_path_match(j, '$.n > 3'), jsonb_path_query_first(j, '$.a[*] ? (@ > 3)')
FROM (VALUES ('{"n":1,"a":[1,5,4]}'::jsonb)) AS d(j);
```

```text
f │ t │ f │ 5
```

Во втором столбце путь действительно вернул один элемент — логическое `false`. Проверка существования поэтому истинна. В первом столбце фильтр отбросил значение 1 и последовательность опустела. Последний столбец показывает, почему первый найденный элемент не обязательно минимален.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-07) · [Документация](91-further-reading.md#sources)
