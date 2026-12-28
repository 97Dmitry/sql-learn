# Контекст полномочий и публикация

## Definitions

По умолчанию `SECURITY INVOKER` запускает код с полномочиями вызывающей роли. У `DEFINER` права владельца нужны только для узкого действия. `current_user` внутри может отличаться от `session_user`. Владельцем назначают отдельную минимальную роль без входа, суперправ и обхода RLS; учитывают и права владельца таблицы. Если вызывающему и так разрешен запрос, сначала оставь `INVOKER`.

Далее — **проект для рецензии**, не команда для стенда. Предпосылки: администратор подготовил доверенные схемы `report_api` и `private_data`, доступ на создание в них закрыт посторонним. Существует `private_data.batch(id bigint PRIMARY KEY,closed boolean NOT NULL)`; владельцу функции разрешено читать нужные поля, группе `reviewers` разрешено узнавать **по любому id** только статус закрытия и наличие записи. Код публикуется от имени этого владельца. При иной политике добавь проверку субъекта до чтения.

```sql
BEGIN;
CREATE FUNCTION report_api.is_closed(p_id bigint) RETURNS boolean
LANGUAGE SQL STABLE SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$ SELECT b.closed FROM private_data.batch b WHERE b.id=$1 $$;
REVOKE ALL ON FUNCTION report_api.is_closed(bigint) FROM PUBLIC;
GRANT USAGE ON SCHEMA report_api TO reviewers;
GRANT EXECUTE ON FUNCTION report_api.is_closed(bigint) TO reviewers;
COMMIT;
```

Здесь `GRANT USAGE` требует полномочий на схему: его выполняет ее владелец либо роль с правом передачи, при необходимости заранее отдельным шагом подготовительного плана. Временная схема при явном перечислении идет последней. Для таблиц и типов при неявном `pg_temp` PostgreSQL способен искать ее раньше остальных. Системные функции и операторы тоже требуют доверенного разрешения имен. Квалифицируй прикладные объекты полностью.

## Advanced Notes

Выдача `EXECUTE` группе не отменяет доступ через `PUBLIC`, наследование и другие записи ACL. У новых функций PostgreSQL обычно есть разрешение исполнения для `PUBLIC`. Удаляй его сразу, проверяй привилегии создавшей роли по умолчанию и существующие выдачи при замене. Атрибуты `prosecdef`, `proconfig` и владелец `proowner` видны в `pg_proc`, эффективное право проверяй для точной сигнатуры.

## Core Examples

<!-- check:read -->
```sql
SELECT current_user,session_user,has_schema_privilege('academy','USAGE') AS visible,
       has_function_privilege(current_user,'pg_catalog.lower(text)','EXECUTE') AS permitted;
```

```text
sql_student │ sql_student │ t │ t
```

## Hidden Pitfalls

Проверь также вызываемые функции, временные объекты, возможность замены объектов в пути, прямой доступ к исходной таблице и различимость «нет строки» / «нет права». Безобидные по отдельности признаки могут раскрывать закрытую информацию. Логи ошибок не должны включать исходные секреты. Доверие к схеме требует контроля тех, кто имеет в ней `CREATE`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-07) · [Документация](91-further-reading.md#sources)
