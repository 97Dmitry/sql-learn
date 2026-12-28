# Состояние после исключения

## Definitions

`GET DIAGNOSTICS v_rows = ROW_COUNT` получает число строк последней команды (`bigint`). `GET STACKED DIAGNOSTICS` доступен в обработчике; там же есть `SQLSTATE` и `SQLERRM`. Для решения о восстановлении пользуйся кодом и, если нужно, именем ограничения. Текст сообщения зависит от языка и версии.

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

Ожидаем `2, 23505` в уведомлении и только ключ 1 в таблице. Запись 2 откатилась вместе с защищенным блоком. Саму таблицу и ключ 1 удалит внешний откат. Если ошибка вызвана другим ограничением, `RAISE;` передает исходную ошибку дальше.

## Hidden Pitfalls

Не делай `WHEN OTHERS THEN RETURN NULL` общим протоколом: это скрывает дефекты; кроме того, `OTHERS` не перехватывает `query_canceled` и `assert_failure`. Обработчик дороже обычной ветки. При ожидаемых отказах конвертации сначала рассмотри проверку ввода с поддержкой мягкой ошибки.

## Core Examples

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

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-03) · [Документация](91-further-reading.md#sources)
