# Документация и самостоятельная работа

## Последовательность переопределений work_mem

В файле задано 4 МиБ, для роли 8 МиБ. После входа пользователь установил 16 МиБ через `SET`, а в новой транзакции 2 МиБ через `SET LOCAL`. По описанию `SET` предскажи значения после `COMMIT`, последующего `RESET` и нового входа. Как проверить источник на каждом шаге, не читая файлы сервера?

## Временные файлы и задержки на диске

Составь план наблюдений для сортировки, которая не помещается в память. Что в плане запроса покажет использование временных файлов? Какие измерения за тот же интервал помогут отличить рост объёма временных записей от увеличения очереди на диске или недостатка кэша?

## Источники

- [PostgreSQL 18 · Значения параметров в pg_settings](https://www.postgresql.org/docs/18/view-pg-settings.html)
- [PostgreSQL 18 · Способы задания параметров](https://www.postgresql.org/docs/18/config-setting.html)
- [PostgreSQL 18 · SET и SET LOCAL](https://www.postgresql.org/docs/18/sql-set.html)
- [PostgreSQL 18 · Изменение конфигурации через ALTER SYSTEM](https://www.postgresql.org/docs/18/sql-altersystem.html)
- [PostgreSQL 18 · Память и другие ресурсы сервера](https://www.postgresql.org/docs/18/runtime-config-resource.html)
- [PostgreSQL 18 · Настройки планировщика запросов](https://www.postgresql.org/docs/18/runtime-config-query.html)
- [PostgreSQL 18 · Журнал предзаписи и контрольные точки](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 · Функции управления конфигурацией](https://www.postgresql.org/docs/18/functions-admin.html)

[К оглавлению](README.md)
