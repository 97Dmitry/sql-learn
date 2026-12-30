# Значения и идентификаторы в динамическом SQL

Во фрагменте `WHERE p.price >= $1 ORDER BY p.rating DESC` порог цены — значение, `rating` — имя столбца, `DESC` — ключевое слово. В PL/pgSQL команда `EXECUTE` выполняет SQL, записанный в строке. Параметр `$1` внутри неё получает первое значение из `USING`. На место имени таблицы, столбца или ключевого слова такой параметр поставить нельзя. Например, если передать в `ORDER BY $1` текст `rating`, у всех строк получится одинаковый ключ сортировки — строка `'rating'`. Порядок товаров по рейтингу такой запрос не задаёт.

Если меняется только порог, достаточно обычного запроса с переменной. Для двух вариантов сортировки часто удобны две статические ветви. Формировать текст во время выполнения имеет смысл, когда меняется структура команды или каждый раз нужен новый план.

## Правила подстановки в format

`format('%I', name)` оформляет один идентификатор по правилам `quote_ident`. Для схемы и таблицы нужны два идентификатора: точка внутри одного имени останется его частью. При `NULL` вместо имени `%I` вызовет ошибку.

`%L` оформляет литерал как `quote_nullable`: удваивает апострофы в строке, а для `NULL` вставляет четыре символа `NULL` без кавычек. В отличие от него, `quote_literal(NULL)` возвращает SQL-значение `NULL`. Тогда соединение частей команды через `||` тоже даст `NULL`. `%s` вставляет текст без экранирования: используй его только для фрагментов, заранее заданных в самой программе.

<!-- check:read -->
```sql
SELECT format('%I.%I','sales','Unit Price') AS pair,
       format('%I','sales.Unit Price') AS one_name,
       format('%L','O''Brien') AS literal, format('%L',NULL) AS null_token,
       quote_literal(NULL::text) IS NULL AS is_null;
```

```text
sales."Unit Price" │ "sales.Unit Price" │ 'O''Brien' │ NULL │ t
```

Сравни первые два столбца результата. В `sales."Unit Price"` точка разделяет схему и имя объекта. В `"sales.Unit Price"` она входит в одно имя. В четвёртом столбце показан текст `NULL`, а последнее значение `t` подтверждает, что `quote_literal` вернула настоящий SQL-`NULL`.

## Параметры EXECUTE

При `EXECUTE команда INTO [STRICT] получатель USING ...` PL/pgSQL заново планирует команду. Имена переменных внутри текста не заменяются. Параметры данных работают в оптимизируемых командах, например `SELECT` и `UPDATE`. Если служебная команда требует литерала, проверь её синтаксис отдельно. Обычный `EXECUTE` не меняет `FOUND`; число обработанных строк можно получить через `GET DIAGNOSTICS ... = ROW_COUNT`. У `RETURN QUERY EXECUTE` значение `FOUND` истинно, если запрос вернул строки.

## Выбор товара по цене или рейтингу

В `first_product13` клиент выбирает код `cost` или `score`. Функция сама сопоставляет ему имя столбца и отклоняет всё остальное, включая `NULL`. Только после проверки она формирует `ORDER BY`. Порог `p_min` передаётся отдельно. Обрати внимание: `$1` внутри строки здесь означает `p_min`, хотя первый аргумент самой функции — `p_key`.

```sql
BEGIN;
CREATE FUNCTION sandbox.first_product13(p_key text,p_min numeric)
RETURNS TABLE(id bigint,listed numeric) LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = pg_catalog, pg_temp AS $fn$
DECLARE v_col text;
BEGIN
  v_col := CASE p_key WHEN 'cost' THEN 'price' WHEN 'score' THEN 'rating' END;
  IF v_col IS NULL OR p_min IS NULL THEN
    RAISE EXCEPTION 'Недопустимый параметр' USING ERRCODE='22023';
  END IF;
  RETURN QUERY EXECUTE format(
    'SELECT p.product_id,p.price FROM academy.products p
     WHERE p.price >= $1 ORDER BY p.%I DESC NULLS LAST,p.product_id LIMIT 1', v_col)
    USING p_min;
END;
$fn$;
SELECT id,listed FROM sandbox.first_product13('score',40);
ROLLBACK;
```

<!-- check:read -->
```sql
SELECT p.product_id,p.price FROM academy.products p WHERE p.price>=40
ORDER BY p.rating DESC NULLS LAST,p.product_id LIMIT 1;
```

```text
2 │ 1299.00
```

При коде `score` имя `rating` подставляется вместо `%I`, а число 40 передаётся через `USING`. В контрольном запросе эти части уже указаны явно. Из товаров с ценой от 40 первым по убыванию рейтинга идёт товар 2. Вторая колонка содержит его цену 1299,00, хотя для сортировки использован рейтинг. При равных рейтингах первым будет меньший `product_id`. Чтобы гарантировать порядок нескольких строк при чтении табличной функции, задай его и во внешнем запросе.

Даже корректно заключённое в кавычки имя может обозначать закрытый столбец. Сначала ограничь выбор допустимыми кодами. Принимать готовое условие `WHERE`, список имён или выражение от клиента нельзя. Направление сортировки тоже выбирай из констант программы. Проверка вида `IF код NOT IN (...) THEN ...` пропустит `NULL`: условие будет неизвестным, и ветвь отказа не выполнится.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-07) · [Документация](91-further-reading.md#источники)
