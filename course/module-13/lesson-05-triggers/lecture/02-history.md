# Запись старой и новой цены в журнал

На отдельном пустом стенде создай таблицу предложений и журнал. В этом опыте номер предложения не меняется, а `NULL` означает, что цену ещё согласуют. Журнал и исходная таблица принадлежат одной роли. Такая схема позволяет проверить совместный откат записей, но владелец может исправить историю, поэтому для независимого аудита её недостаточно.

Перед вызовом `capture13` триггер сравнивает прежнюю и новую цены. В журнал попадут только строки, в которых цена изменилась. Функция возвращает `NULL`. PostgreSQL игнорирует возвращаемое значение триггера `AFTER`, поэтому обновление сохраняется.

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

Первый `UPDATE` затрагивает все три строки. У предложения 1 цена уже равна 10. У предложения 2 цена впервые стала известна, у предложения 3 она выросла с 5 до 10. Поэтому в журнале будут только `(2,NULL,10)` и `(3,5,10)`. Вторая команда снова присваивает предложению 2 цену 10. Она обновит одну строку, а журнал останется прежним.

`statement_timestamp()` даёт общее время для событий команды, `current_user` указывает действующую роль. Уникальный `seq` позволяет однозначно отсортировать записи, но порядок получения номеров не определяет порядок фиксации параллельных транзакций. Если требуются последовательные версии одного предложения, храни номер ревизии и согласуй его изменение между сеансами.

## Повторные записи в журнале

Если обработчик снова обновляет исходную таблицу, он может вызвать сам себя. Убедись, что рекурсия заканчивается. Отдельный журнал устраняет прямой повтор, но его собственный триггер может косвенно обратиться к исходной таблице. Проверь всю цепочку. Если приложение дублирует работу триггера, в истории появятся две записи об одном изменении. После отката исчезнут и изменение, и запись в журнале: для регистрации неудачных попыток эта схема не подходит.

## Переходные таблицы

Для обычной таблицы `AFTER`-триггер может получить сразу все старые и новые строки команды через `REFERENCING OLD TABLE AS old_set NEW TABLE AS new_set`. Это переходные таблицы: `old_set` содержит строки до обновления, `new_set` — после. В первом `UPDATE` из примера в каждую попали бы три строки, включая предложение с неизменной ценой. Чтобы найти прежнюю и новую версии одной строки, сопоставь их по неизменяемому ключу. На одинаковый порядок строк в двух таблицах рассчитывать нельзя. Тогда итоги всей команды можно записать одним запросом. Переходные таблицы несовместимы с триггерами ограничений, `UPDATE OF` и перечислением нескольких событий. У `INSERT … ON CONFLICT DO UPDATE` возможны срабатывания и для вставки, и для обновления.

## Как найти триггеры таблицы

В `pg_trigger` у внутренних триггеров поле `tgisinternal` равно `true`. Такие триггеры PostgreSQL создаёт, например, для проверки внешних ключей. Чтобы прочитать определение, используй `pg_get_triggerdef(oid)`. Даже если число изменённых строк прежнее, дополнительная работа триггера может потребовать новых прав и блокировок и увеличить время выполнения.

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

Для обеих таблиц `has_internal` истинно, а `has_user` ложно. В них есть внутренние триггеры PostgreSQL, но нет пользовательских триггеров для записи истории.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-05) · [Документация](91-further-reading.md#источники)
