# Состояние сеанса и длительность транзакции

В `pg_stat_activity` найди серверный процесс по `pid` и времени запуска `backend_start`. После отключения тот же PID может получить другой процесс. `backend_xid` показывает назначенный идентификатор транзакции верхнего уровня. `backend_xmin` показывает нижнюю границу видимости, которую процесс сообщает серверу для очистки версий. По времени начала транзакции нельзя определить, когда она получила снимок.

Выполняй запрос ниже у наблюдателя (`observer`) в режиме автофиксации. Для каждого измерения отправляй его заново. `clock_timestamp()` возвращает время вызова, а `now()` внутри транзакции сохраняет время её начала.

Вычитая `xact_start` из текущего времени, ты получаешь возраст открытой транзакции. Если транзакции нет, `xact_start` равен `NULL`, поэтому и вычисленный интервал будет `NULL`.

`query_start` указывает на начало текущей команды, а если она уже закончена — последней команды. `state_change` показывает, когда процесс перешёл в текущее состояние. В примере из введения на часах 10:02. Поскольку команда началась в 10:00, а простой — в 10:01, в `query_age` будет две минуты, в `state_age` — одна.

В состоянии `active` команда выполняется или ждёт ресурс. Например, `wait_event_type='Lock'` означает ожидание блокировки. В состоянии `idle` сервер ждёт команду вне транзакции, в `idle in transaction` — внутри неё. При `idle in transaction (aborted)` нужно восстановиться после ошибки.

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

## Что видит сам наблюдатель

Проверь, как выглядит сам наблюдатель во время запроса. Условие по `pg_backend_pid()` выбирает именно текущее подключение. Метка приложения удобна для отбора, но её можно изменить. Не собирай тексты чужих запросов: в них могут быть параметры и персональные данные.

<!-- check:read -->
```sql
SELECT state,xact_start IS NOT NULL AS in_transaction,query_start>=xact_start AS ordered,
       datname=current_database() AS local_db
FROM pg_stat_activity WHERE pid=pg_backend_pid();
```

```text
active │ t │ t │ t
```

На PostgreSQL наблюдатель видит собственный запрос в состоянии `active`. Три значения `t` подтверждают, что транзакция открыта, запрос начался не раньше транзакции и процесс подключён к текущей базе.

В браузерном тренажёре работает один экземпляр PGlite. В этой сборке `state`, `query_start` и `xact_start` для текущего процесса не заполнены. Отсюда `f` при проверке `IS NOT NULL` и `∅` (SQL `NULL`) при сравнении времён. Делать вывод об отсутствии транзакции по этому результату нельзя. Для A и B нужен [отдельный стенд](../../../labs/README.md).

<!-- check:browser -->
```text
∅ │ f │ ∅ │ t
```

## Когда открытая транзакция удерживает снимок

В A выполни `BEGIN ISOLATION LEVEL REPEATABLE READ;`, затем `SELECT product_id FROM academy.products WHERE product_id=1;`, затем `ROLLBACK;`. После каждой команды сделай короткую паузу для запроса наблюдателя. В B ничего не меняй. Уложись в лимит простоя.

Сразу после `BEGIN` транзакция уже открыта, но снимок данных ещё не получен. После чтения A может простаивать с установленным `backend_xmin` и препятствовать очистке, хотя никто не ждёт блокировки. При `READ COMMITTED` между командами читатель может уже освободить снимок.

[Оглавление](README.md) · [Правила урока](../../../reference/module-10.md#урок-06) · [Документация](91-further-reading.md#источники)
