# Проверка от лица обычного исполнителя

## Граница полномочий

Суперпользователи и роли с атрибутом `BYPASSRLS` обходят политики даже при `FORCE ROW LEVEL SECURITY`. У обычного владельца таблицы этот режим снимает исключение, связанное с владением. Сам владелец сохраняет право изменить политику. Для реального приложения назначают независимого владельца и проверяют доступ из роли, которой будут выполняться запросы.

## Core Examples

В изолированной `sandbox` можно показать обе стороны границы в одной роли. Убедись в отсутствии `sandbox.private_note`, не меняй права роли. Имена `owner_name` здесь моделируют владельцев строк, а созданной таблицей владеет `sql_student`.

```sql
BEGIN;
CREATE TABLE sandbox.private_note (id int PRIMARY KEY, owner_name name NOT NULL, body text);
INSERT INTO sandbox.private_note VALUES (1,current_user,'mine'),(2,'other_user','other');
ALTER TABLE sandbox.private_note ENABLE ROW LEVEL SECURITY;
CREATE POLICY mine ON sandbox.private_note FOR ALL TO sql_student
  USING (owner_name = current_user) WITH CHECK (owner_name = current_user);
SELECT id FROM sandbox.private_note ORDER BY id;
ALTER TABLE sandbox.private_note FORCE ROW LEVEL SECURITY;
SELECT id FROM sandbox.private_note ORDER BY id;
UPDATE sandbox.private_note SET body='checked' WHERE id=2 RETURNING id;
SAVEPOINT bad_owner;
```

До FORCE владелец видит 1 и 2, затем только 1. UPDATE недоступной строки вернет ноль строк. Следующую команду и восстановление отправляй раздельно из интерактивного `psql`.

```sql
UPDATE sandbox.private_note SET owner_name='other_user' WHERE id=1;
```

Ожидается отказ `42501` из-за политики для новой версии. Если отказа нет, остановись и откати весь опыт. После ожидаемого отказа:

```sql
ROLLBACK TO bad_owner;
SELECT id, owner_name FROM sandbox.private_note ORDER BY id;
ROLLBACK;
```

<!-- check:read -->
```sql
SELECT row_security_active('academy.orders') AS enforced_here,
       relrowsecurity AS enabled, relforcerowsecurity AS forced
FROM pg_class WHERE oid='academy.orders'::regclass;
```

```text
f │ f │ f
```

## Advanced Notes

Обычные предикаты пользователя проверяются с учетом защитного барьера; планировщик может перенести функции с атрибутом `LEAKPROOF` перед фильтром. Не приписывай такой атрибут произвольному коду. Целостность (включая UNIQUE и внешние ключи) проверяется с учетом скрытых строк. Ошибки могут косвенно раскрывать факт существования ключа; RLS не регулирует `TRUNCATE` и `REFERENCES`.

## Counterexamples and Anti-Patterns

У всех клиентов приложения одна общая роль: `current_user` одинаков. Доверять произвольной клиентской настройке `tenant_id` нельзя. Нужна проверенная привязка субъекта к контексту, которую вызывающий не может подменить. У владельца таблицы есть возможность изменить политику; опыт с FORCE не доказывает защищенность от владельца.

## Hidden Pitfalls

Для представления по умолчанию политики базовой таблицы зависят от владельца представления; при `security_invoker=true` учитывается вызывающий. `SET row_security=off` не дает обычной роли обхода: если запрос подлежит фильтрации, он получит ошибку. Это полезно, когда молчаливая неполная выгрузка недопустима.

[Оглавление](README.md) · [Правила урока](../../../reference/module-14.md#урок-03) · [Документация](91-further-reading.md#sources)
