# Как раздать права группе

## Definitions

Роль — именованный субъект всего кластера. `LOGIN` позволяет быть начальной ролью соединения. Роль `NOLOGIN` удобна как владелец или группа полномочий. `session_user` обычно обозначает исходную учетную запись, `current_user` — исполнителя, по которому проверяются права. Они расходятся, например, в функции `SECURITY DEFINER`.

## Syntax and Forms

Пример плана для администратора в отдельной базе. Имена условны, пароли сюда не входят. У `LOGIN` собственной парольной аутентификации без установленного пароля не получится.

```sql
CREATE ROLE report_reader NOLOGIN;
CREATE ROLE report_api LOGIN;
GRANT report_reader TO report_api WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;
GRANT CONNECT ON DATABASE shop TO report_reader;
```

## Logical Model

В PostgreSQL 16+ наследование управляется каждым предоставлением членства. Атрибут роли `INHERIT` задает исходное значение для новых предоставлений ей. На пути через группы нужны соответствующие разрешения на каждом ребре; альтернативный путь может сохранить доступ. Специальные атрибуты вроде `CREATEDB` автоматически через членство не наследуются.

## Core Examples

<!-- check:read -->
```sql
SELECT session_user, current_user, rolcanlogin, rolsuper, rolcreaterole, rolbypassrls
FROM pg_roles WHERE rolname = current_user;
```

```text
sql_student │ sql_student │ t │ f │ f │ f
```

<!-- check:read -->
```sql
SELECT pg_has_role('sql_admin','MEMBER') AS member,
       pg_has_role('sql_admin','USAGE') AS active,
       pg_has_role('sql_admin','SET') AS can_switch;
```

```text
f │ f │ f
```

`MEMBER` проверяет членство, в том числе косвенное, `USAGE` — доступность привилегий прямо сейчас через эту роль, `SET` — возможность `SET ROLE`. Это три разных вопроса. Права можно получить и независимо от проверяемой группы.

## Counterexamples and Anti-Patterns

Сделать API членом роли-владельца ради одного отчета опасно: владение дает возможность менять определение и удалять объект. `WITH ADMIN OPTION` на роль и `WITH GRANT OPTION` на привилегию объекта делегируют разные действия.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-01) · [Документация](91-further-reading.md#sources)
