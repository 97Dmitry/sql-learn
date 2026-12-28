# Две проверки одной строки

## Definitions

Row Level Security (RLS) — правила конкретной таблицы для отдельных строк. Сначала нужны объектные разрешения. При включенной RLS и отсутствии применимой разрешающей политики доступ к строкам по умолчанию закрыт для ролей, на которые действует защита. Создание политики само по себе не включает RLS.

## Syntax and Forms

`CREATE POLICY имя ON таблица [AS PERMISSIVE | RESTRICTIVE] [FOR ALL | SELECT | INSERT | UPDATE | DELETE] [TO роли] [USING (...)] [WITH CHECK (...)]`. Для SELECT и DELETE задают только условие чтения существующей строки, для INSERT — только проверки новой, для UPDATE — оба. Для ALL и UPDATE при опущенном `WITH CHECK` используется `USING`, если задано.

## Logical Model

Для одной команды и одного вида проверки разрешающие условия складываются через `OR`, ограничивающие — через `AND` с их результатом. Если операция требует нескольких видов доступа, например UPDATE с чтением столбцов, учитывай еще и соответствующие SELECT-политики. Они не становятся альтернативой UPDATE. Сначала отбираются доступные строки, затем проверяются результаты изменений, включая поправки `BEFORE ROW`. Невыполнение `WITH CHECK` отвергает команду целиком.

## Core Examples

<!-- check:read -->
```sql
WITH tests(id,owner_old,owner_new,open) AS (VALUES (1,'a','a',true),(2,'b','a',true),(3,'a','b',true),(4,'a','a',NULL))
SELECT id, CASE WHEN (owner_old='a' AND open) IS NOT TRUE THEN 'hidden'
                WHEN owner_new='a' THEN 'allowed' ELSE 'rejected' END AS result
FROM tests ORDER BY id;
```

```text
1 │ allowed
2 │ hidden
3 │ rejected
4 │ hidden
```

Это модель двух заданных условий для независимых попыток. Нельзя заключать из нее, что движок физически вычислит каждую проверку ровно один раз или что строка `1` сохранится при ошибке в той же команде.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-03) · [Документация](91-further-reading.md#sources)
