# Цена повторного использования

## Definitions

Если каждый потребитель забирает только несколько разных ключей, общий полный проход может проиграть нескольким адресным поискам. Если оба читают почти все строки с дорогим вычислением, дублирование может стоить дороже хранения.

## Core Examples

<!-- check:read -->
```sql
WITH q AS (SELECT order_id, order_status FROM orders)
SELECT (SELECT count(*) FROM q WHERE order_status='paid') AS paid_n,
       (SELECT count(*) FROM q WHERE order_status='delivered') AS delivered_n;
```

```text
13 │ 7
```

Эту задачу можно выразить и одной агрегацией с двумя `FILTER`. Прежде чем подбирать указания оптимизатору, спроси, требуются ли два отдельных чтения вообще.

<!-- check:read -->
```sql
SELECT proname, provolatile FROM pg_proc
WHERE oid IN ('pg_catalog.random()'::regprocedure,
              'pg_catalog.now()'::regprocedure,
              'pg_catalog.abs(integer)'::regprocedure)
ORDER BY proname COLLATE "C";
```

```text
abs │ i
now │ s
random │ v
```

## Advanced Notes

В `pg_proc` маркировки `i`, `s`, `v` означают `IMMUTABLE`, `STABLE`, `VOLATILE`. Пример `WITH r AS (SELECT random() AS x) SELECT a.x,b.x FROM r a CROSS JOIN r b` возвращает одно и то же сохраненное значение в обеих колонках. Замена CTE двумя вызовами снимет гарантию. Равенство двух случайных чисел само по себе не доказывает способ исполнения.

## Hidden Pitfalls

Невостребованный читающий CTE может не исполняться. Если родитель просит лишь часть, производство иногда останавливается досрочно, но сортировка или соединение могут затребовать все. Эти рассуждения неприменимы к изменяющему CTE, который выполняется до конца. `EXPLAIN` с `ANALYZE` запускает команду, здесь он не нужен.

[Оглавление](README.md) · [Правила урока](../../../reference/module-06.md#урок-02) · [Документация](91-further-reading.md#sources)
