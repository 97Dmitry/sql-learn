# Дополнительное чтение

## Ожидание транзакций при построении индекса

В описании `CREATE INDEX` найди, какие транзакции мешают начать каждый проход, а затем сопоставь их с фазами `pg_stat_progress_create_index`. Нарисуй последовательность для двух сеансов: один удерживает старый снимок без записи, другой строит индекс. Когда завершение первого сеанса может повлиять на второй?

## Тайм-аут клиента

Составь план наблюдений для случая, когда клиент потерял соединение во время построения. Различи три исхода: сервер ещё работает, индекс уже пригоден для запросов, остался недействительный индекс. По каким данным их можно отличить и чего нельзя установить только по имени объекта? Ограничься проектом без запуска команд изменения.

## Источники

- [PostgreSQL 18 · Статистика таблиц и индексов](https://www.postgresql.org/docs/18/monitoring-stats.html)
- [PostgreSQL 18 · Размеры объектов базы](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · Состояние индекса в pg_index](https://www.postgresql.org/docs/18/catalog-pg-index.html)
- [PostgreSQL 18 · Зависимости ограничений в pg_constraint](https://www.postgresql.org/docs/18/catalog-pg-constraint.html)
- [PostgreSQL 18 · Режимы построения индекса](https://www.postgresql.org/docs/18/sql-createindex.html)
- [PostgreSQL 18 · Перестроение индекса](https://www.postgresql.org/docs/18/sql-reindex.html)
- [PostgreSQL 18 · Фазы и счётчики прогресса](https://www.postgresql.org/docs/18/progress-reporting.html)
- [PostgreSQL 18 · Очистка старых версий](https://www.postgresql.org/docs/18/routine-vacuuming.html)

[К оглавлению](README.md)
