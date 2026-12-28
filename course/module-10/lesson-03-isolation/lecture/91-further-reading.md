# Дальнейшее чтение

## Long Read

Разбери в документации по RC пример `DELETE` с изменением подходящих строк во время ожидания: проверка текущей версии не превращает оператор в новый полный обход всех ранее отвергнутых строк.

## Sources

- [PostgreSQL 18 · `transaction-iso`](https://www.postgresql.org/docs/18/transaction-iso.html)
- [Вставка и арбитр конфликта](https://www.postgresql.org/docs/18/sql-insert.html), [классификация действий `MERGE`](https://www.postgresql.org/docs/18/sql-merge.html)
- [Уникальность и ожидание транзакции](https://www.postgresql.org/docs/18/index-unique-checks.html), [наблюдение по PID](https://www.postgresql.org/docs/18/functions-info.html)
- [PostgreSQL 18 · `sql-set-transaction`](https://www.postgresql.org/docs/18/sql-set-transaction.html)
- [PostgreSQL 18 · `mvcc-serialization-failure-handling`](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html)
- [PostgreSQL 18 · `sql-begin`](https://www.postgresql.org/docs/18/sql-begin.html)

## Self-Study Prompts

В какой момент при конкурентной вставке с `DO NOTHING` можно надёжно узнать идентификатор существующей записи? Добавь в расписание третьего клиента, удаляющего её.

Найди бизнес-инвариант, который удобнее выразить уникальностью, чем проверкой пустоты. Где потребуется участие всех писателей?

[К оглавлению](README.md)
