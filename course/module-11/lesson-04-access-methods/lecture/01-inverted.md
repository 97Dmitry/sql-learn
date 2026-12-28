# Обратное отображение элементов

## Definitions

Метод доступа реализует организацию поиска, **операторный класс** задает конкретную интерпретацию ключей и поддерживаемые операции. В GIN один документ может породить много ключей. Частые элементы имеют длинные списки адресов или отдельные деревья. При запросе списки комбинируются и при необходимости кандидаты перепроверяются.

## Syntax and Forms

У `array_ops` предусмотрены `&&`, `@>`, `<@`, `=`. Наличие обоих элементов отличается от пересечения хотя бы по одному. Запись `'office' = ANY(search_tags)` сама по себе не является оператором из этого перечня; при смене формы следи за `NULL` и контекстом трехзначного результата.

## Core Examples

<!-- check:read -->
```sql
SELECT product_id, search_tags @> ARRAY['office','chair'] AS both,
       search_tags && ARRAY['office','chair'] AS either
FROM academy.products WHERE product_id IN (4,5,7,17) ORDER BY product_id;
```

```text
4 │ f │ f
5 │ f │ t
7 │ t │ t
17 │ t │ t
```

<!-- check:read -->
```sql
SELECT product_id, attributes->'ports' AS ports FROM academy.products
WHERE attributes @> '{"ports":["hdmi"]}'::jsonb ORDER BY product_id;
```

```text
8 │ ["usb-c", "hdmi"]
15 │ ["usb-c", "hdmi", "usb-a"]
```

У `jsonb_ops` есть поддержка `@>`, `@?`, `@@` и трех операторов существования. `jsonb_path_ops` формирует более специфичные ключи по пути и значению; часто компактнее, но не индексирует структуры без конечных значений вроде `{"a":{}}` обычным поисковым ключом. Для JSONPath извлекаются лишь поддерживаемые условия; наличие `@@` не гарантирует узкого поиска.

## Counterexamples and Anti-Patterns

Индекс на `attributes` не совпадает с левым операндом `(attributes->'ports') ? 'hdmi'`. Для этой формы возможен отдельный индекс на выражении `USING gin ((attributes->'ports'))`. Запрос через вложенное вхождение в примере соответствует контракту массива строк. Если `ports` бывает объектом с ключом `hdmi`, эти условия расходятся.

<!-- check:read -->
```sql
SELECT v, (v->'ports') ? 'hdmi' AS exists_at_top,
       v @> '{"ports":["hdmi"]}'::jsonb AS in_array
FROM (VALUES ('{"ports":{"hdmi":true}}'::jsonb),('{"ports":["hdmi"]}')) t(v) ORDER BY in_array;
```

```text
{"ports": {"hdmi": true}} │ t │ f
{"ports": ["hdmi"]} │ t │ t
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-04) · [Документация](91-further-reading.md#sources)
