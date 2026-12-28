# Возраст и состояние

## Definitions

Серверный процесс соединения имеет `pid` и время запуска `backend_start`. PID переиспользуются. Момент начала транзакции и возраст закрепленного снимка различны. `backend_xid` — назначенный верхнеуровневый XID, `backend_xmin` — горизонт процесса, который может препятствовать удалению старых версий.

## Syntax and Forms

В `observer` в автокоммите выполняй отдельное чтение на каждом шаге. `clock_timestamp()` фиксирует текущее время вызова, `now()` внутри блока стоит на времени его начала. У `active` с `wait_event_type='Lock'` операция запущена и ждет. `idle` ожидает следующую команду вне блока; `idle in transaction` внутри блока; `idle in transaction (aborted)` требует восстановления.

```sql
SELECT application_name,pid,backend_start,state,wait_event_type,wait_event,
       clock_timestamp()-xact_start AS tx_age,
       clock_timestamp()-query_start AS query_age,
       clock_timestamp()-state_change AS state_age,
       backend_xid,backend_xmin,pg_blocking_pids(pid) AS blockers
FROM pg_stat_activity
WHERE datname=current_database() AND usename=current_user
  AND application_name IN ('course-A','course-B')
ORDER BY application_name,pid;
```

## Core Examples

Сравни с собственным запросом. Метка приложения помогает отбору, доказательством личности она не служит. Не выгружай тексты чужих запросов с параметрами и персональными данными.

<!-- check:read -->
```sql
SELECT state,xact_start IS NOT NULL AS in_transaction,query_start>=xact_start AS ordered,
       datname=current_database() AS local_db
FROM pg_stat_activity WHERE pid=pg_backend_pid();
```

```text
active │ t │ t │ t
```

В **браузерном тренажёре** используется один экземпляр PGlite. Для текущего процесса в этой сборке не заполнены `state`, `query_start` и `xact_start`. `∅` здесь обозначает SQL `NULL`. Вывод не позволяет заключить, что транзакции нет. Наблюдение за A и B проводи на [отдельном стенде](../../../labs/README.md).

<!-- check:browser -->
```text
∅ │ f │ ∅ │ t
```

## Counterexamples and Anti-Patterns

В RC между операторами читатель может уже не держать снимок. В RR `BEGIN` сам по себе еще не закрепляет снимок. И наоборот, завершившая чтение RR-транзакция с `backend_xmin` способна задерживать очистку без ожидания чужой блокировки. Сравни в A `BEGIN ISOLATION LEVEL REPEATABLE READ;`, паузу, обычный `SELECT product_id FROM academy.products WHERE product_id=1;`, паузу, `ROLLBACK;`. После каждого шага B ничего не меняет, наблюдатель повторяет запрос. Не сиди в блоке дольше учебного лимита.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-06) · [Документация](91-further-reading.md#sources)
