# Генерация номеров при вставке

В описании столбцов идентификаторов сравни `GENERATED ALWAYS` и `BY DEFAULT`. Выясни, как секция получает свойства идентификатора родительской таблицы и чем это отличается от обычного наследования.

В разделе о `nextval` найди порядок вычисления номера и проверки конфликта ключей. Объясни, почему пропуск в нумерации возможен даже после успешного завершения команды.

## Источники

- [PostgreSQL 18 · Преобразование при записи](https://www.postgresql.org/docs/18/typeconv-query.html)
- [PostgreSQL 18 · Символьные типы](https://www.postgresql.org/docs/18/datatype-character.html)
- [PostgreSQL 18 · Числовые типы](https://www.postgresql.org/docs/18/datatype-numeric.html)
- [PostgreSQL 18 · Коды ошибок](https://www.postgresql.org/docs/18/errcodes-appendix.html)
- [PostgreSQL 18 · Вставка строк и обработка конфликтов](https://www.postgresql.org/docs/18/sql-insert.html)
- [PostgreSQL 18 · Значения по умолчанию](https://www.postgresql.org/docs/18/ddl-default.html)
- [PostgreSQL 18 · Столбцы идентификаторов](https://www.postgresql.org/docs/18/ddl-identity-columns.html)
- [PostgreSQL 18 · Ограничения таблиц](https://www.postgresql.org/docs/18/ddl-constraints.html)
- [PostgreSQL 18 · Транзакции и частичный откат](https://www.postgresql.org/docs/18/tutorial-transactions.html)
- [PostgreSQL 18 · Создание точки сохранения](https://www.postgresql.org/docs/18/sql-savepoint.html)
- [PostgreSQL 18 · Откат к точке сохранения](https://www.postgresql.org/docs/18/sql-rollback-to.html)
- [PostgreSQL 18 · Функции последовательностей](https://www.postgresql.org/docs/18/functions-sequence.html)

## Повторная поставка с прежними номерами

После изменения внутренней нумерации в таблице поставщик повторно прислал данные о той же партии товара. Какие сведения о первоначальной поставке позволят отличить повтор от новой записи? Придумай пример, в котором одного внутреннего номера недостаточно.

[К оглавлению](README.md)
