# Дальнейшее чтение

## Long Read

Исследуй согласованный снимок при параллельной логической выгрузке. Разбери, какие доказательства после PITR подтверждают полноту финансовых событий, если часть операций успела уйти внешнему получателю.

Сравни повтор чтения на экспортированном снимке с хранением неизменной поставки. Проследи, что переживет разрыв соединения и повтор через неделю. Для целей восстановления по XID, времени и LSN выясни, в какой момент применяется настройка включения границы.

## Sources

- [PostgreSQL 18 · `queries-table-expressions`](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [PostgreSQL 18 · `functions-aggregate`](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [PostgreSQL 18 · `functions-window`](https://www.postgresql.org/docs/18/functions-window.html)
- [PostgreSQL 18 · `queries-union`](https://www.postgresql.org/docs/18/queries-union.html)
- [PostgreSQL 18 · `functions-admin`](https://www.postgresql.org/docs/18/functions-admin.html)
- [PostgreSQL 18 · `transaction-iso`](https://www.postgresql.org/docs/18/transaction-iso.html)
- [PostgreSQL 18 · `sql-insert`](https://www.postgresql.org/docs/18/sql-insert.html)
- [PostgreSQL 18 · `using-explain`](https://www.postgresql.org/docs/18/using-explain.html)
- [PostgreSQL 18 · `continuous-archiving`](https://www.postgresql.org/docs/18/continuous-archiving.html)
- [PostgreSQL 18 · `runtime-config-wal`](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [PostgreSQL 18 · `backup-dump`](https://www.postgresql.org/docs/18/backup-dump.html)
- [PostgreSQL 18 · `warm-standby`](https://www.postgresql.org/docs/18/warm-standby.html)

## Self-Study Prompts

Какие дополнительные времена и идентификаторы пришлось бы хранить, чтобы пересчитать отчет по дате события и по дате поступления сведений? Построй пример поздней коррекции задним числом.

Как отличить повтор запроса от новой версии отчета, если `L,T` совпадают, а состав поставки изменился? Что нужно сохранить у получателя, чтобы при восстановлении отправителя из вчерашней копии не возник второй эффект?

[К оглавлению](README.md)
