# Порядок аргументов и разделители

## Definitions

Агрегат-коллекция сводит группу к одному значению, внутри которого остается последовательность. Чтобы она была воспроизводима, ключи упорядочения должны различать все элементы с наблюдаемо разным содержимым. Равные ключи оставляют свободу реализации.

## Syntax and Forms

`array_agg(value ORDER BY k DESC NULLS LAST, id)`, `string_agg(value, ', ' ORDER BY k,id)`, `jsonb_agg(value ORDER BY k,id)`. Список сортировки идет после всех аргументов. Число в нем — выражение, а не позиция результирующего поля.

## Logical Model

Для каждой группы вычисляется свой вход. Внутренний порядок относится к аргументам, внешний — к уже полученным строкам. Сортировка источника заранее не универсальная гарантия: последующие операции, в частности соединение, могут изменить порядок подачи.

## Core Examples

<!-- check:read -->
```sql
SELECT product_id, array_agg(price ORDER BY valid_from, price_history_id) AS prices,
       string_agg(change_reason, ' → ' ORDER BY valid_from, price_history_id) AS notes
FROM price_history WHERE product_id IN (1,10)
GROUP BY product_id ORDER BY product_id DESC;
```

```text
10 │ {349.00,320.00,315.00} │ Launch price → Monitor week promo → Late same-day correction
1 │ {949.00,899.00} │ Launch price → Seasonal reduction
```

Для товара 10 есть два изменения с одной меткой времени. Приоритет по идентификатору определяет договор представления, а не доказательство реальной последовательности двух внешних событий.

<!-- check:read -->
```sql
SELECT array_agg(x ORDER BY i) AS arr, string_agg(x,'/' ORDER BY i) AS line,
       jsonb_agg(x ORDER BY i) AS doc, jsonb_agg_strict(x ORDER BY i) AS present
FROM (VALUES (1,'A'),(2,NULL),(3,''),(4,'B')) AS v(i,x);
```

```text
{A,NULL,"",B} │ A//B │ ["A", null, "", "B"] │ ["A", "", "B"]
```

## Counterexamples and Anti-Patterns

`string_agg` пропускает пропущенные значения, но оставляет пустые строки. Разделитель перед каждым следующим непустым в смысле `NULL` значением берется из соответствующей строки; если он `NULL`, склейка произойдет без разделителя. Восстановить исходные поля из произвольного текста так обычно нельзя.

## Массив или объект с конкурирующими ключами

`json_agg` и `jsonb_agg` сохраняют в массиве отдельное место для каждого аргумента, включая SQL `NULL`, который превращается в JSON `null`. `json_object_agg` и `jsonb_object_agg` используют два аргумента: текстовое представление ключа и значение. Ключ не может быть SQL `NULL`. Дубликат ключа требует отдельного решения.

<!-- check:read -->
```sql
SELECT json_agg(v ORDER BY n), json_object_agg(k, v ORDER BY n),
       jsonb_object_agg(k, v ORDER BY n), jsonb_object_agg(k, v ORDER BY n DESC)
FROM (VALUES (1,'x',7), (2,'y',NULL), (3,'x',5)) AS t(n,k,v);
```

```text
[7, null, 5] │ { "x" : 7, "y" : null, "x" : 5 } │ {"x": 5, "y": null} │ {"x": 7, "y": null}
```

У `json` в тексте видны оба `x`, но при разборе получатель может сохранить только один. У `jsonb` последнее значение побеждает уже при сборке. Изменение сортировки поменяло сам факт в отчете. Порядок ключей в напечатанном `jsonb` от этого не становится пользовательским порядком обхода.

Если повтор запрещен, в PostgreSQL 18 есть `jsonb_object_agg_unique`: конфликт становится ошибкой. Если нужно сохранить историю, дай каждому событию место в массиве с собственным ключом порядка. Если значима последняя версия, определи, какая из равных по времени версий считается последней.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-06) · [Документация](91-further-reading.md#sources)
