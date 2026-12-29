# Источники по SQL и PostgreSQL

## С чего начать

В [учебном разделе PostgreSQL](https://www.postgresql.org/docs/18/tutorial-select.html) показано, как выбрать столбцы и строки одной таблицы. Есть [перевод на русский язык](https://postgrespro.ru/docs/postgresql/18/tutorial-select). В учебном пособии Е. П. Моргунова [«PostgreSQL. Основы языка SQL»](https://edu.postgrespro.ru/sql_primer.pdf) примеры и упражнения построены на базе авиаперевозок. Для первого знакомства с выборкой подойдёт глава 6.

Если уже умеешь писать запросы, обратись к книге Е. П. Моргунова [«PostgreSQL. Профессиональный SQL»](https://edu.postgrespro.ru/advanced_sql.pdf). Примеры из книг могут относиться к другим версиям сервера. Для упражнений курса сверяй синтаксис и поведение команд с документацией PostgreSQL 18.

## Где искать правило

| Вопрос | Раздел документации PostgreSQL 18 |
| --- | --- |
| Как записать имя, строку, число или комментарий? | [Лексическая структура SQL](https://www.postgresql.org/docs/18/sql-syntax-lexical.html) |
| Из каких строк получается результат? | [Табличные выражения: FROM, WHERE, GROUP BY, HAVING](https://www.postgresql.org/docs/18/queries-table-expressions.html) |
| Что можно написать после `SELECT`? | [Список выражений](https://www.postgresql.org/docs/18/queries-select-lists.html), [полный синтаксис SELECT](https://www.postgresql.org/docs/18/sql-select.html) |
| В каком порядке придут строки? | [Сортировка](https://www.postgresql.org/docs/18/queries-order.html), [LIMIT и OFFSET](https://www.postgresql.org/docs/18/queries-limit.html) |
| Каков тип результата выражения? | [Типы данных](https://www.postgresql.org/docs/18/datatype.html), [функции и операторы](https://www.postgresql.org/docs/18/functions.html), [преобразования типов](https://www.postgresql.org/docs/18/typeconv.html) |
| Как читать план и объяснять ожидания? | [EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html), [параллельная работа транзакций](https://www.postgresql.org/docs/18/mvcc.html), [статистика сервера](https://www.postgresql.org/docs/18/monitoring-stats.html) |
| Что означает код ошибки? | [Таблица SQLSTATE](https://www.postgresql.org/docs/18/errcodes-appendix.html) |

[Полное оглавление документации](https://www.postgresql.org/docs/18/) · [Указатель по лекциям](reference-index.md) · [Краткие правила](reference/README.md)

## Как проверить утверждение

Найди описание команды или функции, посмотри типы аргументов, примечания и раздел о совместимости со стандартом SQL. Для поведения, которое зависит от версии или настроек, укажи условия опыта. Составь небольшой пример, в котором два возможных объяснения дают разные результаты. Отдельно запиши, что обещает документация и что удалось наблюдать при запуске.

В конце каждой лекции есть ссылки на разделы документации по теме урока. Если в статье или в обсуждении приводят пример с другим результатом, сравни версии сервера, типы данных и настройки сеанса. Затем проверь пример на учебном сервере.
