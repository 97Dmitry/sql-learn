# Цепочка разрешений и права по умолчанию

## Logical Model

Для нового подключения проверь возможность входа, правило аутентификации и `CONNECT` к базе. Для обычного доступа по имени к `s.t` требуется `USAGE` схемы, затем право на операцию с таблицей или ее столбцами. Право `CREATE` схемы позволяет создавать объекты в ней. `search_path` управляет поиском имен. Полная квалификация имени не обходит проверку прав.

```sql
GRANT USAGE ON SCHEMA analytics TO report_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA analytics TO report_reader;
ALTER DEFAULT PRIVILEGES FOR ROLE report_owner IN SCHEMA analytics
    GRANT SELECT ON TABLES TO report_reader;
```

Если миграцию запустил `deploy` от своего имени, членство в `report_owner` не применит его умолчания. Проверь `current_user` в момент создания. Менять владельца позже недостаточно для пересчета ACL (списка выданных прав). Правила по схеме добавляют права к глобальным умолчаниям этой базы; локальный `REVOKE` не вычитает глобальную выдачу.

## Core Examples

<!-- check:read -->
```sql
SELECT has_database_privilege(current_database(),'CONNECT') AS enter_db,
       has_schema_privilege('academy','USAGE') AS resolve_name,
       has_table_privilege('academy.orders','SELECT') AS read_orders,
       has_table_privilege('academy.orders','UPDATE') AS write_orders,
       has_schema_privilege('sandbox','CREATE') AS lab_create;
```

```text
t │ t │ t │ f │ t
```

<!-- check:read -->
```sql
SELECT n.nspname, pg_get_userbyid(n.nspowner) AS owner,
       has_schema_privilege(n.oid, 'CREATE') AS can_create
FROM pg_namespace n WHERE n.nspname IN ('academy','public','sandbox') ORDER BY 1;
```

```text
academy │ sql_admin │ f
public │ pg_database_owner │ f
sandbox │ sql_student │ t
```

## Advanced Notes

`PUBLIC` обозначает все роли, включая будущие. Эффективные права складываются; локального запрета, перекрывающего другое разрешение, у обычных `GRANT` нет. `REVOKE SELECT ON analytics.sales FROM report_api` не отменяет выдачу группе. При отзыве делегированных прав разбери цепочку выдач и последствия `RESTRICT` / `CASCADE`.

## Hidden Pitfalls

Для `UPDATE ... WHERE ... RETURNING` нужны права изменения целевых колонок и `SELECT` на читаемые поля. `has_column_privilege` учитывает и табличную выдачу. `nextval` при `serial` требует права на отдельную последовательность (`USAGE` либо `UPDATE`); внутренняя генерация `IDENTITY` при обычной вставке такого отдельного разрешения не требует. `MAINTAIN` дает серьезные возможности обслуживания, не нужен читателю. `NULL` в `relacl` означает стандартные начальные права, а не пустое множество. Уже найденные в сеансе имена могут остаться доступными после отзыва `USAGE` схемы: проверку повторяй в новом подключении.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-01) · [Документация](91-further-reading.md#sources)
