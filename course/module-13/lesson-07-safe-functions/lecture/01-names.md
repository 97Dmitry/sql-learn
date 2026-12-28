# Значения, имена и фрагменты синтаксиса

## Definitions

Параметр `$1` внутри исполняемой строки задает значение выражения из `USING`. Параметрами нельзя заменить таблицу, столбец или ключевое слово. Если набор форм мал, несколько статических ветвей зачастую проще. Динамический текст оправдан, когда меняется структура запроса или нужен новый план на каждом вызове.

## Syntax and Forms

`format('%I', name)` цитирует одно имя, как `quote_ident`. Схему и таблицу подставляют по отдельности. `%L` ведет себя как `quote_nullable`, включая текст `NULL` без кавычек; `quote_literal(NULL)` возвращает SQL-пропуск, с которым конкатенация строки команды может дать `NULL`. `%s` пишет текст как есть и не годится для непроверенного ввода. При `NULL` в `%I` возникнет ошибка.

## Core Examples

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

## Logical Model

При `EXECUTE команда INTO [STRICT] получатель USING ...` PL/pgSQL планирует текст заново. Имена переменных в строке автоматически не заменяются. Параметризированные значения поддерживают оптимизируемые команды; для служебной команды с обязательным литералом проверь конкретную грамматику. `EXECUTE` не устанавливает `FOUND`; для числа строк есть `GET DIAGNOSTICS`. У `RETURN QUERY EXECUTE` свой контракт `FOUND`.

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

## Counterexamples and Anti-Patterns

Кавычки обеспечивают корректное обозначение имени, но не разрешение читать произвольную колонку. Разрешенные значения задает закрытое отображение из публичных кодов в константы. Не принимай готовый фрагмент `WHERE`, произвольное выражение или список имен. Учитывай и `NULL` при проверке допуска: условие с неизвестным исходом не должно приводить к разрешению.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-07) · [Документация](91-further-reading.md#sources)
