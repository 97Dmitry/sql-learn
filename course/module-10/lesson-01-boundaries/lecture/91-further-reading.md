# Как клиент управляет транзакциями

В описании `psql` найди параметры `AUTOCOMMIT`, `ON_ERROR_ROLLBACK` и `ON_ERROR_STOP`. Проследи, кто открывает транзакцию, кто ставит точку сохранения и кто решает, читать ли следующую команду из файла.

## Одна строка `-c` и два запуска клиента

Сравни по документации два варианта отправки команд: одна строка `-c` с несколькими SQL-операторами и два независимых запуска `psql`. Где заканчивается соединение? Как явный `COMMIT` внутри строки повлияет на результат, если следующая команда завершится ошибкой? Для проверки используй только чтение.

## Потеря ответа на `COMMIT`

Составь две последовательности событий, в которых клиент получил одинаковую ошибку сети, а платёж в базе зафиксирован только в одном случае. Укажи, что можно выяснить при новом подключении, если известны лишь сумма и номер счёта. Какие сведения об операции позволят отличить повтор от нового платежа?

## Источники

- [Введение в транзакции](https://www.postgresql.org/docs/18/tutorial-transactions.html)
- [`BEGIN`: начало транзакции](https://www.postgresql.org/docs/18/sql-begin.html)
- [`COMMIT`: фиксация](https://www.postgresql.org/docs/18/sql-commit.html)
- [`ROLLBACK`: отмена транзакции](https://www.postgresql.org/docs/18/sql-rollback.html)
- [`SAVEPOINT`: создание точки сохранения](https://www.postgresql.org/docs/18/sql-savepoint.html)
- [`ROLLBACK TO`: частичный откат](https://www.postgresql.org/docs/18/sql-rollback-to.html)
- [`RELEASE SAVEPOINT`: освобождение точки](https://www.postgresql.org/docs/18/sql-release-savepoint.html)
- [Клиент `psql`: запуск команд и обработка ошибок](https://www.postgresql.org/docs/18/app-psql.html)
- [Коды ошибок PostgreSQL](https://www.postgresql.org/docs/18/errcodes-appendix.html)

[К оглавлению](README.md)
