# Что происходит сейчас

## Definitions

`pg_stat_activity` показывает процессы. `query_start` относится к запросу, `xact_start` — к транзакции; у неактивного клиента время начала последнего запроса не является длительностью текущего выполнения. Разбирай интервал по `clock_timestamp()`, особенно в длинной транзакции. В `pg_locks` смотри конфликтующие объекты и `granted`, а не число записей само по себе.

## Syntax and Forms

Только свои сеансы в этой базе. `application_name` служит меткой, ее может выбирать клиент. Идентифицируй процесс парой PID и времени запуска, не включай SQL и параметры в публичный отчет.

```sql
SELECT pid, backend_start, application_name, state, wait_event_type, wait_event,
       CASE WHEN state='active' THEN clock_timestamp()-query_start END AS running,
       clock_timestamp()-xact_start AS tx_age, pg_blocking_pids(pid) AS blockers
FROM pg_stat_activity WHERE usename=current_user AND datname=current_database()
ORDER BY xact_start NULLS LAST, pid;
```

## Core Examples

<!-- check:read -->
```sql
SELECT state='active' AS running_now, query_start IS NOT NULL AS known_start,
       datname=current_database() AS own_db
FROM pg_stat_activity WHERE pid=pg_backend_pid();
```

```text
t │ t │ t
```

В **браузерном тренажёре** для одиночного процесса PGlite состояние и время начала запроса не заполнены. Проверка равенства с `NULL` дала неизвестное значение (`∅`), а `IS NOT NULL` вернула `false`. Для наблюдения за выполняющимся запросом из второго сеанса нужен [серверный стенд](../../../labs/README.md).

<!-- check:browser -->
```text
∅ │ f │ t
```

## Logical Model

Сначала локализуй задержку (клиент, очередь пула, установление соединения, сервер, возврат данных). В повторных срезах отдели активных от ожидающих клиент и от `idle in transaction`. Пустой список блокировщиков не исключает IO, CPU, сетевое ожидание или уже закончившийся конфликт. Наблюдения из разных источников могут относиться к различным моментам.

## Hidden Pitfalls

У обычной роли часть данных других пользователей скрыта. Не подменяй недоступные поля нулями. Накопительная статистика может кэшироваться на время транзакции в зависимости от `stats_fetch_consistency`; для независимых измерений выйди из транзакции между снимками. Чрезмерно частый опрос сам создает нагрузку.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-07) · [Документация](91-further-reading.md#sources)
