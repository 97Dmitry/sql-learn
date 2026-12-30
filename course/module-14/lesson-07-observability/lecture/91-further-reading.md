# Документация и самостоятельная работа

## Когда долгий запрос попадёт в статистику

Сравни в документации способы обновления `pg_stat_activity`, `pg_stat_database` и `pg_stat_statements`. Пусть запрос начался до первого снимка, продолжал работать во время второго и завершился до третьего. Где можно увидеть активный процесс, где завершённый вызов и где сведения относятся сразу ко всей базе? Учти задержку публикации статистики.

## Можно ли восстановить процентиль по среднему и максимуму

Возьми 20 длительностей и за 95-й процентиль прими 19-е значение в порядке возрастания. Составь второй набор из 20 наблюдений с теми же суммой и максимумом, но другим 19-м значением. Какие данные нужно сохранить при сборе измерений, чтобы различить эти случаи?

## Источники

- [PostgreSQL 18 · Текущая активность и накопительная статистика](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [PostgreSQL 18 · Сведения о блокировках в pg_locks](https://www.postgresql.org/docs/18/view-pg-locks.html)
- [PostgreSQL 18 · Статистика запросов в pg_stat_statements](https://www.postgresql.org/docs/18/pgstatstatements.html)
- [PostgreSQL 18 · Автоматическая запись планов с auto_explain](https://www.postgresql.org/docs/18/auto-explain.html)
- [PostgreSQL 18 · Параметры журналирования](https://www.postgresql.org/docs/18/runtime-config-logging.html)
- [PostgreSQL 18 · Параметры сбора статистики](https://www.postgresql.org/docs/18/runtime-config-statistics.html)
- [PostgreSQL 18 · Сведения о сеансе, ролях и правах доступа](https://www.postgresql.org/docs/18/functions-info.html)

[К оглавлению](README.md)
