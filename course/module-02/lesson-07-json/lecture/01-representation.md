# Представление и извлечение

## Definitions

`json` сохраняет введенный текст, включая пробелы, порядок ключей и повторы, при обработке его разбирают. `jsonb` хранит декомпозированное представление, для повторенного ключа остается последнее значение. Равенство `jsonb` имеет смысл на уровне значений; у `json` нет обычного встроенного равенства. Порядок элементов массива при сравнении на равенство важен.

## Syntax and Forms

После `->` укажи ключ типа `text` или целочисленный индекс с нуля, отрицательный индекс идет с конца. После `#>` — путь `text[]`: `doc #> '{parts,0,name}'`. Для текстовых аналогов правила адресации те же. Отсутствующий путь или неподходящая структура при извлечении дают SQL-`NULL`.

## Core Examples

<!-- check:read -->
```sql
SELECT '{"k":1, "k":2}'::json AS raw, '{"k":1, "k":2}'::jsonb AS stored,
       '{"items":[{"n":7}]}'::jsonb #>> '{items,0,n}' AS field;
```

```text
{"k":1, "k":2} │ {"k": 2} │ 7
```

<!-- check:read -->
```sql
SELECT id, doc IS NULL AS no_doc, doc ? 'x' AS has_key,
       jsonb_typeof(doc->'x') AS kind, doc->'x' AS original, doc->>'x' AS plain
FROM (VALUES (1,NULL::jsonb),(2,'{}'),(3,'{"x":null}'),(4,'{"x":"null"}'),
             (5,'{"x":5}'),(6,'{"x":"5"}')) AS v(id,doc) ORDER BY id;
```

```text
1 │ t │ ∅ │ ∅ │ ∅ │ ∅
2 │ f │ f │ ∅ │ ∅ │ ∅
3 │ f │ t │ null │ null │ ∅
4 │ f │ t │ string │ "null" │ null
5 │ f │ t │ number │ 5 │ 5
6 │ f │ t │ string │ "5" │ 5
```

## Logical Model

`jsonb_typeof` дает **текст** `object`, `array`, `string`, `number`, `boolean` или `null`; у входа SQL-`NULL` нет типа JSON-значения. В выводе четвертой строки кавычки отличают JSON-строку. После текстового извлечения строки 5 и 6 теряют различие. Для разбора целых чисел одного `number` недостаточно: дроби и переполнение остаются возможны.

<!-- check:read -->
```sql
SELECT product_id, attributes->>'brand' AS brand,
       CASE WHEN jsonb_typeof(attributes->'ram_gb') = 'number'
            THEN (attributes->>'ram_gb')::numeric END AS memory_gb
FROM products WHERE product_id IN (1,2,9) ORDER BY product_id;
```

```text
1 │ Aster │ 16
2 │ Aster │ 32
9 │ ∅ │ ∅
```

## Counterexamples and Anti-Patterns

`attributes->>'ram_gb' > '8'` сравнивает строки. Вторая ловушка — `WHERE kind_ok AND unsafe_cast(...)`: на порядок вычисления частей `AND` рассчитывать нельзя. Защищай саму скалярную операцию подходящей ветвью `CASE`. У `jsonb` входные числа должны помещаться в `numeric`; исходная строка с дублирующимися ключами после приведения уже не восстанавливается.

## Какой тип у корня документа

`pg_typeof` сообщает SQL-тип выражения. `json_typeof` для `json` и `jsonb_typeof` для `jsonb` возвращают текст с видом верхнего значения: `object`, `array`, `string`, `number`, `boolean` или `null`. SQL `NULL` на входе дает SQL `NULL`. В первом столбце ниже четыре буквы, во втором отсутствует даже строка с именем типа.

<!-- check:read -->
```sql
SELECT json_typeof('null'::json), jsonb_typeof(NULL::jsonb),
       json_typeof('"42"'::json), jsonb_typeof('42'::jsonb);
```

```text
null │ ∅ │ string │ number
```

После извлечения через `->>` отличить `"42"` от `42` по одному получившемуся тексту уже нельзя. Если строковые числа запрещены контрактом, проверь форму значения до извлечения в текст.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-07) · [Документация](91-further-reading.md#sources)
