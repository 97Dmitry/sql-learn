# Планирование и замена функции

Сравни статический запрос в PL/pgSQL с `EXECUTE` при двух разных порогах цены. В каком случае PostgreSQL может использовать уже подготовленный план? По описанию `CREATE OR REPLACE FUNCTION` проверь, что станет с выданными правами и с настройкой `search_path`, если при замене её не указать.

## Представление для чтения статуса

Предложи вариант чтения статуса через представление. По разделам о схемах и привилегиях установи, какие права понадобятся для доступа к самому представлению. Выясни, чьи права и политики защиты строк будут применяться к исходной таблице. Сможет ли пользователь получить больше сведений, чем при вызове `is_closed`?

## Источники

- [PostgreSQL 18 · Создание и замена функции](https://www.postgresql.org/docs/18/sql-createfunction.html)
- [PostgreSQL 18 · Присваивание, выполнение команд и диагностика](https://www.postgresql.org/docs/18/plpgsql-statements.html)
- [PostgreSQL 18 · Разрешение имён и кэширование планов](https://www.postgresql.org/docs/18/plpgsql-implementation.html)
- [PostgreSQL 18 · Форматирование строк и цитирование имён](https://www.postgresql.org/docs/18/functions-string.html)
- [PostgreSQL 18 · Схемы и порядок поиска объектов](https://www.postgresql.org/docs/18/ddl-schemas.html)
- [PostgreSQL 18 · Привилегии и их начальные значения](https://www.postgresql.org/docs/18/ddl-priv.html)
- [PostgreSQL 18 · Предоставление прав](https://www.postgresql.org/docs/18/sql-grant.html)
- [PostgreSQL 18 · Отзыв прав](https://www.postgresql.org/docs/18/sql-revoke.html)
- [PostgreSQL 18 · Сведения о сеансе и проверка привилегий](https://www.postgresql.org/docs/18/functions-info.html)

[К оглавлению](README.md)
