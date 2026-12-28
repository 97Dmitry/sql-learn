# Переменные и получение строк

## Definitions

PL/pgSQL исполняет вложенные блоки `DECLARE … BEGIN … EXCEPTION … END;`. Объявления и обработчик необязательны; `BEGIN` внутри тела открывает область кода. Переменная без начального значения равна `NULL`. `v academy.orders.order_id%TYPE` заимствует тип, `r academy.orders%ROWTYPE` — структуру строки, `record` принимает форму результата при присваивании. Это не перенос проверок таблицы на значение переменной.

## Syntax and Forms

`:=` присваивает значение. `SELECT выражение INTO v FROM …` внутри PL/pgSQL записывает первую строку, а при пустоте — пропуск. Это другой смысл, чем у верхнеуровневого `SELECT INTO` с созданием таблицы. Переменная `FOUND` различает отсутствие и полученную строку с `NULL`. Сохрани ее сразу: следующий `PERFORM запрос_без_SELECT`, `SELECT INTO` или DML может изменить признак.

`INTO STRICT` требует ровно одну строку. Ноль строк вызывает `NO_DATA_FOUND` (`P0002`), две и более — `TOO_MANY_ROWS` (`P0003`). Для `SELECT count(*)` без группировки и `HAVING` даже пустой вход дает одну строку с нулем. Обработчик `P0002` в таком запросе не обнаружит отсутствия совпадений.

```sql
BEGIN;
CREATE FUNCTION sandbox.item_qty(p_item bigint) RETURNS integer
LANGUAGE plpgsql STABLE AS $body$
DECLARE v_qty academy.order_items.quantity%TYPE;
BEGIN
  SELECT i.quantity INTO STRICT v_qty FROM academy.order_items i
  WHERE i.order_item_id = p_item;
  RETURN v_qty;
EXCEPTION WHEN no_data_found THEN
  RETURN NULL;
END;
$body$;
SELECT sandbox.item_qty(18), sandbox.item_qty(-1);
ROLLBACK;
```

## Core Examples

<!-- check:read -->
```sql
SELECT v.k, i.quantity, i.order_item_id IS NOT NULL AS found_row
FROM (VALUES (18),(-1)) v(k) LEFT JOIN order_items i ON i.order_item_id=v.k ORDER BY v.k;
```

```text
-1 │ ∅ │ f
18 │ 1 │ t
```

## Counterexamples and Anti-Patterns

Условие `WHERE order_id = order_id` может дать неоднозначность параметра и поля либо тавтологию на непустых ключах. Оставляй `p_` аргументам, `v_` переменным и используй квалификацию. При `INSERT`/`UPDATE`/`DELETE`/`MERGE … RETURNING … INTO` несколько строк вызывают ошибку и без `STRICT`. Обычный `SELECT` без получателя в PL/pgSQL недопустим; для игнорируемого результата есть `PERFORM`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-03) · [Документация](91-further-reading.md#sources)
