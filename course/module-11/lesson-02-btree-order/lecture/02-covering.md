# Ключ, полезная нагрузка и видимость

## Syntax and Forms

`CREATE [UNIQUE] INDEX имя ON схема.таблица (ключи) INCLUDE (столбцы)` помещает дополнительные значения на листья. Они не определяют уникальность, не образуют границы поиска и не обеспечивают сортировку. Выражения в списке `INCLUDE` недопустимы. В стандартном B-tree содержимое ключа доступно при чтении; методы, хранящие лишь фрагменты исходного значения, могут этого не позволять.

```sql
BEGIN;
CREATE INDEX events_recent ON sandbox.events (account_id, occurred_at DESC, event_id DESC)
INCLUDE (amount);
EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)
SELECT event_id,occurred_at,amount FROM sandbox.events
WHERE account_id=7 ORDER BY occurred_at DESC,event_id DESC LIMIT 3;
ROLLBACK;
```

`ANALYZE` внутри `EXPLAIN` исполняет запрос. Здесь разрешен только проверенный `SELECT` без побочных эффектов. Сначала получи его результат отдельно, затем найди тип узла и строки, обращения к буферам и `Heap Fetches` при наличии. В `08.07` гарантированы минимум две строки у счета, запрос может вернуть меньше трех.

## Advanced Notes

Кандидат для `Index Only Scan` должен уметь отдать необходимые значения. Для каждого найденного адреса проверяется бит `all-visible` страницы. При отсутствии отметки видимость проверяют в heap; счетчик таких обращений не равен числу физических чтений с диска. `Index Scan` с данными из таблицы и `Index Only Scan` с частыми проверками видимости могут стоить близко.

## Core Examples

<!-- check:read -->
```sql
SELECT indnkeyatts AS keys, indnatts-indnkeyatts AS extra, indisunique
FROM pg_index WHERE indexrelid='academy.idx_orders_user_id_created_at'::regclass;
```

```text
2 │ 0 │ f
```

## Hidden Pitfalls

В B-tree с `INCLUDE` не применяется дедупликация одинаковых ключей. Широкое значение на листьях способно сделать запись слишком большой и сорвать вставку. Изменение включенного поля уменьшает возможности HOT. При сравнении индексов фиксируй их размер, стоимость записи, частоту изменений и фактическую пользу чтения.

[Оглавление](README.md) · [Правила урока](../../../reference/module-11.md#урок-02) · [Документация](91-further-reading.md#sources)
