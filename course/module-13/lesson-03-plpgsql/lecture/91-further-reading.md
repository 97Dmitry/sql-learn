# Подготовка запросов и обработка ошибок в PL/pgSQL

В разделе о реализации PL/pgSQL выясни, когда сервер готовит запрос в редко выполняемой ветви. Может ли ошибка в имени столбца обнаружиться только после нескольких успешных вызовов функции? Сопоставь момент разбора выражения и момент выбора плана.

## Сохранение сведений об ошибке

Прочитай о завершении подтранзакции при исключении. Сравни запись в журнал до ошибки, в обработчике и после него. Что сохранится при откате внешней транзакции? Выбери сведения из `GET STACKED DIAGNOSTICS`, по которым можно определить причину отказа без публикации исходного текста.

## Источники

- [PostgreSQL 18 · Структура блока PL/pgSQL](https://www.postgresql.org/docs/18/plpgsql-structure.html)
- [PostgreSQL 18 · Объявления переменных и типы](https://www.postgresql.org/docs/18/plpgsql-declarations.html)
- [PostgreSQL 18 · Присваивание, выполнение команд и диагностика](https://www.postgresql.org/docs/18/plpgsql-statements.html)
- [PostgreSQL 18 · Возврат результатов, циклы и обработка ошибок](https://www.postgresql.org/docs/18/plpgsql-control-structures.html)
- [PostgreSQL 18 · Сообщения и исключения RAISE](https://www.postgresql.org/docs/18/plpgsql-errors-and-messages.html)
- [PostgreSQL 18 · Разрешение имён и кэширование планов](https://www.postgresql.org/docs/18/plpgsql-implementation.html)
- [PostgreSQL 18 · Справочник кодов SQLSTATE](https://www.postgresql.org/docs/18/errcodes-appendix.html)

[К оглавлению](README.md)
