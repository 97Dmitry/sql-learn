# Фиксация внутри цикла

По разделу об управлении транзакциями в PL/pgSQL выясни, что происходит с курсором цикла при первой фиксации. Курсор хранит позицию в результате запроса. Если два исполнителя выбирают задания, как освобождение блокировок повлияет на ещё не обработанные строки?

## Подтверждение результата

Сопоставь обычный `COMMIT` и `COMMIT AND CHAIN`. Какие свойства следующей транзакции определены заранее? Представь, что сервер зафиксировал изменения, но соединение оборвалось до ответа. Какие сведения есть у клиента и по чему он сможет отличить завершённую операцию от прерванной?

## Источники

- [PostgreSQL 18 · Создание процедуры](https://www.postgresql.org/docs/18/sql-createprocedure.html)
- [PostgreSQL 18 · Аргументы и результат CALL](https://www.postgresql.org/docs/18/sql-call.html)
- [PostgreSQL 18 · Различия между процедурами и функциями](https://www.postgresql.org/docs/18/xproc.html)
- [PostgreSQL 18 · Управление транзакциями в PL/pgSQL](https://www.postgresql.org/docs/18/plpgsql-transactions.html)
- [PostgreSQL 18 · Возврат результатов, циклы и обработка ошибок](https://www.postgresql.org/docs/18/plpgsql-control-structures.html)
- [PostgreSQL 18 · Фиксация и продолжение с AND CHAIN](https://www.postgresql.org/docs/18/sql-commit.html)

[К оглавлению](README.md)
