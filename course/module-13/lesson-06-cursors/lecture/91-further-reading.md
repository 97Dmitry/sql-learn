# Прокрутка и сохранение результата курсора

По описаниям `DECLARE` и `FETCH` выясни, когда PostgreSQL может повторно вычислить изменчивое выражение при движении назад. Может ли измениться значение в той же позиции? Найди, какие признаки открытого курсора показывает `pg_cursors` и что можно по ним узнать о его поведении после фиксации.

## Выгрузка при меняющихся данных

Оцени затраты памяти и временного дискового пространства при `WITH HOLD`. Сравни с возобновлением выгрузки новым запросом после разрыва соединения. Какие гарантии можно сохранить по последнему ключу, а для каких понадобится копия исходного результата?

## Источники

- [PostgreSQL 18 · Объявление курсора и режимы чтения](https://www.postgresql.org/docs/18/sql-declare.html)
- [PostgreSQL 18 · Выборка строк и позиционирование](https://www.postgresql.org/docs/18/sql-fetch.html)
- [PostgreSQL 18 · Перемещение без чтения строк](https://www.postgresql.org/docs/18/sql-move.html)
- [PostgreSQL 18 · Закрытие курсора](https://www.postgresql.org/docs/18/sql-close.html)
- [PostgreSQL 18 · Работа с курсорами в PL/pgSQL](https://www.postgresql.org/docs/18/plpgsql-cursors.html)
- [PostgreSQL 18 · Управление транзакциями в PL/pgSQL](https://www.postgresql.org/docs/18/plpgsql-transactions.html)
- [PostgreSQL 18 · Сведения о сеансе и проверка привилегий](https://www.postgresql.org/docs/18/functions-info.html)

[К оглавлению](README.md)
