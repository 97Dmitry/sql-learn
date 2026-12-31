# Какие строки блокирует запрос

В описании `SELECT` найди правила для `LIMIT`, `OFFSET` и `WITH`. Для запроса, который пропускает одну строку и возвращает следующую, составь два списка: строки результата и строки, на которые может потребоваться блокировка. Затем перенеси выбор кандидатов в `WITH` и определи, где должна находиться блокирующая часть запроса.

## Изменение порядка во время ожидания

Пока B ждёт первую строку, A меняет её приоритет и фиксирует изменение. Разбери для `READ COMMITTED`, когда выполнена сортировка и какое значение приоритета вернётся. Отдельно проверь, какой режим на таблице нужен для блокирующего чтения.

## Длительное ожидание одного задания

Придумай последовательность действий, при которой обработчики заканчивают всё новые задания, а одно готовое задание постоянно пропускают. Такое ожидание называют голоданием. Какие показатели помогут отличить голодание отдельного задания от остановки всей очереди?

## Удаление до вставки ссылки

Вернись к опыту с полкой и поменяй порядок удаления и вставки ссылки. Какая команда теперь может получить прежний `SQLSTATE`? Сравни описание внешних ключей с реализацией проверки в PostgreSQL 18.

## Источники

- [Явные блокировки и взаимоблокировки](https://www.postgresql.org/docs/18/explicit-locking.html)
- [Ссылки и исключения](https://www.postgresql.org/docs/18/ddl-constraints.html), [ограничения диапазонов](https://www.postgresql.org/docs/18/rangetypes.html), [наблюдение ожиданий](https://www.postgresql.org/docs/18/functions-info.html)
- Реализация в ветви PostgreSQL 18: [проверка ссылок](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/utils/adt/ri_triggers.c) и [повторный поиск конфликтов](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/executor/execIndexing.c)
- [`SELECT`: блокировка выбранных строк](https://www.postgresql.org/docs/18/sql-select.html)
- [Время начала транзакции, время начала команды и текущее время](https://www.postgresql.org/docs/18/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT)
- [`LOCK`: режимы блокировки таблицы](https://www.postgresql.org/docs/18/sql-lock.html)
- [`UPDATE`: изменение строк и возврат результата](https://www.postgresql.org/docs/18/sql-update.html)
- [Коды ошибок PostgreSQL](https://www.postgresql.org/docs/18/errcodes-appendix.html)

[К оглавлению](README.md)
