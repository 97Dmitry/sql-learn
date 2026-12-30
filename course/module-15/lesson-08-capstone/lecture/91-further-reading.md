# Дальнейшее чтение

## Согласованность отчёта после сбоя

Проследи, как параллельная логическая выгрузка читает данные на одном снимке. Сравни срок доступности экспортированного снимка и сохранённой поставки. Что можно использовать после разрыва соединения и через неделю?

Изучи восстановление по XID, времени и LSN. Как включение границы меняет состояние после воспроизведения WAL? Какие сведения получателя понадобятся для проверки финансовых событий после PITR?

## Источники

- [Соединения и группировка строк](https://www.postgresql.org/docs/18/queries-table-expressions.html)
- [Агрегатные функции и пустые множества](https://www.postgresql.org/docs/18/functions-aggregate.html)
- [Оконные функции и равные значения](https://www.postgresql.org/docs/18/functions-window.html)
- [Сравнение результатов с EXCEPT ALL](https://www.postgresql.org/docs/18/queries-union.html)
- [Экспорт и импорт снимков](https://www.postgresql.org/docs/18/functions-admin.html)
- [Уровни изоляции транзакций](https://www.postgresql.org/docs/18/transaction-iso.html)
- [INSERT: обработка конфликтов и RETURNING](https://www.postgresql.org/docs/18/sql-insert.html)
- [Чтение планов EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html)
- [Архивирование WAL и восстановление на момент времени](https://www.postgresql.org/docs/18/continuous-archiving.html)
- [Параметры остановки восстановления](https://www.postgresql.org/docs/18/runtime-config-wal.html)
- [Согласованная логическая выгрузка](https://www.postgresql.org/docs/18/backup-dump.html)
- [Резервный сервер и воспроизведение журнала](https://www.postgresql.org/docs/18/warm-standby.html)

## Дата события и дата исправления

Построй пример документа, который исправили задним числом. Какие даты и идентификаторы позволят получить два отчёта: по времени события и по времени поступления сведений?

Как отличить повтор запроса от нового выпуска с теми же `L,T`, если состав поставки изменился? Что должен помнить получатель, если отправитель восстановлен из вчерашней копии?

[К оглавлению](README.md)
