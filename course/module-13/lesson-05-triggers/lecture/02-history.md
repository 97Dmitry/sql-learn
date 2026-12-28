# Согласованный журнал двух образов

## Core Examples

Запусти на своей пустой копии. Здесь ключ товара неизменяем по контракту операции, `NULL` — цена на согласовании. Журнал принадлежит той же роли: он позволяет исследовать согласованность, но для независимого аудита прав недостаточно.

```sql
BEGIN;
CREATE TABLE sandbox.offer13 (id integer PRIMARY KEY, price numeric);
CREATE TABLE sandbox.audit13 (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  offer_id integer NOT NULL, was numeric, became numeric,
  noted_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  writer name NOT NULL DEFAULT current_user
);
INSERT INTO sandbox.offer13 VALUES (1,10),(2,NULL),(3,5);
CREATE FUNCTION sandbox.capture13() RETURNS trigger LANGUAGE plpgsql AS $tr$
BEGIN
  INSERT INTO sandbox.audit13(offer_id,was,became)
  VALUES (NEW.id, OLD.price, NEW.price);
  RETURN NULL;
END;
$tr$;
CREATE TRIGGER capture_price AFTER UPDATE ON sandbox.offer13
FOR EACH ROW WHEN (OLD.price IS DISTINCT FROM NEW.price)
EXECUTE FUNCTION sandbox.capture13();
SELECT id,price FROM sandbox.offer13 ORDER BY id;
UPDATE sandbox.offer13 SET price=10;
UPDATE sandbox.offer13 SET price=10 WHERE id=2;
SELECT offer_id,was,became FROM sandbox.audit13 ORDER BY offer_id,seq;
ROLLBACK;
```

Предварительный набор содержит три ключа. Первая команда обновит три строки, но в журнал уйдут `(2,NULL,10)` и `(3,5,10)`. Вторая команда затронет строку без новой записи в журнале. Время у событий одной команды общее. `seq` делает сортировку полной, он не задает порядок фиксации параллельных транзакций. Для строго последовательных бизнес-версий на ключ введи номер ревизии и протокол его обновления.

## Counterexamples and Anti-Patterns

Триггер, который пишет в ту же таблицу без доказанного уменьшения работы, может вызывать себя. Отдельная таблица истории разрывает эту прямую петлю, но проверь и косвенные зависимости. Логика в клиенте, повторяющая запись триггера, удвоит события. Историю неуспешных попыток не получишь из таблицы, откатившейся вместе с основной операцией.

## Advanced Notes

Переходные отношения `REFERENCING OLD TABLE AS old_set NEW TABLE AS new_set` дают `AFTER`-триггеру доступ к наборам образов обычной таблицы. Для обновления сопоставляй их по устойчивому идентификатору. Это способ записать итоги пачки одним запросом. Есть ограничения: не для constraint-триггера, нельзя совместить с `UPDATE OF` и списком нескольких событий. При `INSERT … ON CONFLICT DO UPDATE` возможны обработчики и вставки, и обновления — разбери путь отдельно.

## Hidden Pitfalls

Проверь `pg_trigger`, `tgisinternal` и `pg_get_triggerdef(oid)`. Внешний ключ сам реализуется внутренними обработчиками; их наличие не доказывает наличие пользовательского аудита. Даже при неизменном количестве строк срабатывание может изменить стоимость, блокировки и требования к привилегиям.

<!-- check:read -->
```sql
SELECT c.relname, bool_or(t.tgisinternal) AS has_internal,
       coalesce(bool_or(NOT t.tgisinternal),false) AS has_user
FROM pg_class c LEFT JOIN pg_trigger t ON t.tgrelid=c.oid
WHERE c.oid IN ('academy.order_items'::regclass,'academy.orders'::regclass)
GROUP BY c.relname ORDER BY c.relname;
```

```text
order_items │ t │ f
orders │ t │ f
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-05) · [Документация](91-further-reading.md#sources)
