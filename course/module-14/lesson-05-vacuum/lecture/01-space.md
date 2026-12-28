# Когда версия освобождается

## Definitions

После UPDATE старая версия нужна снимкам, еще имеющим право ее видеть. После DELETE прошлый снимок тоже может читать строку. Пока горизонт видимости удерживается, даже частая очистка не гарантирует удаления всех версий. При подходящих условиях часть работы выполняет очистка страниц в ходе обычного доступа (pruning).

## Logical Model

`VACUUM` находит устранимые версии, обслуживает ссылки из индексов, карты свободного места и видимости. Часть фаз может пропускаться. Пустоты в середине файла годятся для будущих записей этой таблицы; операционная система их не получает. Для отсечения хвоста нужен краткий `ACCESS EXCLUSIVE`; отсечение можно запретить. Основная работа обычного VACUUM с `SHARE UPDATE EXCLUSIVE` совместима с обычным DML.

## Syntax and Forms

Ниже только диагностика. `pg_relation_size` по умолчанию измеряет основную ветвь, `pg_total_relation_size` включает дополнительные структуры. Оценки из `pg_stat_user_tables` могут обновляться с задержкой.

```sql
SELECT relname, n_live_tup, n_dead_tup, n_ins_since_vacuum,
       last_vacuum, last_autovacuum, vacuum_count, autovacuum_count,
       pg_relation_size(relid) AS heap_bytes, pg_total_relation_size(relid) AS total_bytes
FROM pg_stat_user_tables WHERE schemaname='academy' ORDER BY relname;
```

## Core Examples

<!-- check:read -->
```sql
SELECT bool_and(pg_total_relation_size(relid)>=pg_relation_size(relid)) AS sizes_consistent,
       bool_and(n_dead_tup>=0) AS estimates_available
FROM pg_stat_user_tables WHERE schemaname='academy';
```

```text
t │ t
```

## Counterexamples and Anti-Patterns

`VACUUM FULL` переписывает таблицу и перестраивает индексы, нужен запас под новую копию, индексы и WAL. `ACCESS EXCLUSIVE` блокирует и чтение. Длительность, очередь DDL и эффект на реплику требуют окна. Обычный `VACUUM`, как и FULL, нельзя выполнить внутри явного блока транзакции. Регулярный FULL как замена обслуживанию не обоснован.

## Hidden Pitfalls

Разрастание (bloat) — избыточное место относительно полезного объема при рабочем профиле. После нормальной очистки `n_dead_tup` может быть близким к нулю при прежних размерах файлов. Учитывай `fillfactor`, ширину строк, TOAST, индексы и повторное заполнение. Для работающего VACUUM смотри `pg_stat_progress_vacuum` (`relid, phase, heap_blks_total, heap_blks_scanned`); для FULL — `pg_stat_progress_cluster`. Пустой результат между запусками нормален.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-05) · [Документация](91-further-reading.md#sources)
