# Триггеры при сложных изменениях таблицы

По описанию триггеров проследи, какие события возникают при перемещении строки между секциями и при `INSERT … ON CONFLICT DO UPDATE`. Сравни моменты вызова `BEFORE`, обычного `AFTER` и отложенного триггера ограничения. Кто сможет исправить историю, если журнал принадлежит владельцу исходной таблицы? Что потребуется для независимой проверки?

## Порядок действий в двух сеансах

Для опыта с папками отметь, какую строку читает одна транзакция и меняет другая. Объясни обе зависимости. Для подписчика расположи на временной шкале фиксацию `LISTEN`, первое чтение, фиксацию отправителя и завершение транзакции слушателя. Как изменится результат шага 5 при `REPEATABLE READ`? Как хранить подтверждения двух независимых подписчиков?

## Источники

- [PostgreSQL 18 · Порядок срабатывания триггеров](https://www.postgresql.org/docs/18/trigger-definition.html)
- [PostgreSQL 18 · Видимость изменённых строк в триггере](https://www.postgresql.org/docs/18/trigger-datachanges.html)
- [PostgreSQL 18 · Уровни изоляции и сериализуемость](https://www.postgresql.org/docs/18/transaction-iso.html)
- [PostgreSQL 18 · Повтор транзакций после ошибки сериализации](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html)
- [PostgreSQL 18 · Подписка LISTEN и первое чтение данных](https://www.postgresql.org/docs/18/sql-listen.html)
- [PostgreSQL 18 · Доставка и объединение уведомлений](https://www.postgresql.org/docs/18/sql-notify.html)
- [PostgreSQL 18 · Создание триггера и переходные таблицы](https://www.postgresql.org/docs/18/sql-createtrigger.html)
- [PostgreSQL 18 · Переменные и результат триггерной функции](https://www.postgresql.org/docs/18/plpgsql-trigger.html)
- [PostgreSQL 18 · Включение и отключение триггеров таблицы](https://www.postgresql.org/docs/18/sql-altertable.html)
- [PostgreSQL 18 · Сведения о триггерах в pg_trigger](https://www.postgresql.org/docs/18/catalog-pg-trigger.html)

[К оглавлению](README.md)
