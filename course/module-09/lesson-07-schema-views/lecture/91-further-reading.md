# Дальнейшее чтение

## Права на таблицы и порядок вычисления условий

В описании `CREATE VIEW` найди `security_invoker` и `security_barrier`. Для каждой настройки укажи, влияет ли она на проверку прав или на возможность перенести условие из запроса пользователя перед фильтром представления. Сопоставь ограничения автоматического обновления с возможностью использовать `CHECK OPTION`. Затем выясни, каким становится `search_path` на время `REFRESH` и почему выбор схем особенно важен для функции, работающей с правами владельца.

## Допустимое отставание отчёта

Данные могут отставать не более чем на 10 минут. Отчёт рассчитан по состоянию на 09:00, опубликован в 09:08 и открыт в 09:12. По какой отметке следует определять его возраст? Придумай, как сообщить читателю о затянувшемся расчёте, сбое и успешном обновлении без строк.

## Источники

- [PostgreSQL 18 · Схемы и путь поиска](https://www.postgresql.org/docs/18/ddl-schemas.html)
- [PostgreSQL 18 · CREATE VIEW: права и обновляемость](https://www.postgresql.org/docs/18/sql-createview.html)
- [PostgreSQL 18 · Создание материализованного представления](https://www.postgresql.org/docs/18/sql-creatematerializedview.html)
- [PostgreSQL 18 · Условия обновления REFRESH MATERIALIZED VIEW](https://www.postgresql.org/docs/18/sql-refreshmaterializedview.html)
- [PostgreSQL 18 · Хранение результатов запроса](https://www.postgresql.org/docs/18/rules-materializedviews.html)
- [PostgreSQL 18 · Сведения о сеансе и доступных объектах](https://www.postgresql.org/docs/18/functions-info.html)

[К оглавлению](README.md)
