# Обработка исключений и откат изменений блока

Чтобы узнать число строк, обработанных последней успешной командой, выполни `GET DIAGNOSTICS v_rows = ROW_COUNT`. Переменную `v_rows` объяви с типом `bigint`. При ошибке ищи причину в обработчике `EXCEPTION`: там доступны `SQLSTATE` (код), `SQLERRM` (сообщение) и `GET STACKED DIAGNOSTICS` для дополнительных сведений. Текст зависит от языка и версии сервера. Для выбора действия проверь код и, если нужно, таблицу и имя ограничения.

## Повторная вставка первичного ключа

`DO` выполняет анонимный блок один раз. В примере первый `INSERT` находится во внешнем блоке. Две следующие вставки и присваивание `v_stage` входят в блок с обработчиком нарушения уникальности.

```sql
BEGIN;
CREATE TABLE sandbox.inspection (k integer PRIMARY KEY);
DO $do$
DECLARE v_stage integer := 0; v_code text; v_name text;
BEGIN
  INSERT INTO sandbox.inspection VALUES (1);
  BEGIN
    INSERT INTO sandbox.inspection VALUES (2);
    v_stage := 2;
    INSERT INTO sandbox.inspection VALUES (1);
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS v_code = RETURNED_SQLSTATE, v_name = CONSTRAINT_NAME;
    IF v_name IS DISTINCT FROM 'inspection_pkey' THEN RAISE; END IF;
    RAISE NOTICE 'этап %, код %', v_stage, v_code;
  END;
END;
$do$;
SELECT k FROM sandbox.inspection ORDER BY k;
ROLLBACK;
```

Повторная вставка ключа 1 нарушает `inspection_pkey`. PostgreSQL отменяет изменения таблицы внутри вложенного блока, включая успешную вставку ключа 2. Локальные переменные сохраняют значения на момент ошибки. Поэтому `RAISE NOTICE` сообщает этап 2 и код `23505`, а запрос находит только ключ 1. Если имя ограничения другое, `RAISE;` передаёт исходное исключение дальше. В конце внешний `ROLLBACK` отменит и создание таблицы, и первую вставку.

Обработчик `WHEN OTHERS THEN RETURN NULL` скроет, например, ошибку прав. При этом `OTHERS` не перехватывает `query_canceled` и `assert_failure`. Ошибка в самом обработчике передаётся внешнему блоку. Ограничивай область перехвата той командой, для которой знаешь причину сбоя и способ продолжить работу.

## Проверка текста перед преобразованием

Вход в блок с `EXCEPTION` и выход из него дороже обычной проверки условия. Если ошибки ввода ожидаемы, сначала проверь текст с помощью `pg_input_is_valid`. Это подходит для типов, чьи функции ввода умеют сообщать об ошибке без исключения. Сравни четыре значения для `integer`:

<!-- check:read -->
```sql
SELECT s,pg_input_is_valid(s,'integer') AS valid
FROM (VALUES ('001'),('1.2'),('2147483648'),(NULL)) v(s) ORDER BY s COLLATE "C" NULLS LAST;
```

```text
001 │ t
1.2 │ f
2147483648 │ f
∅ │ ∅
```

Ведущие нули в `001` допустимы. Запись `1.2` не подходит для целого числа, а `2147483648` на единицу больше максимума `integer`. В обоих случаях результат равен `false`. Чтобы различить причины, проверь поле `sql_error_code` у `pg_input_error_info`. Если самого текста нет, проверка возвращает `NULL`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-03) · [Документация](91-further-reading.md#источники)
