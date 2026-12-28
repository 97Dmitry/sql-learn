# Ключи и несколько пропусков

## Definitions

Кандидатный ключ — минимальный набор атрибутов, однозначно идентифицирующий факт. Из кандидатов выбирают первичный. Дополнительный `UNIQUE` может быть слабее ключа модели: допускает пропуски и не гарантирует минимальность определения.

## Syntax and Forms

`CONSTRAINT uq_label UNIQUE [NULLS [NOT] DISTINCT] (tenant, label)` проверяет пару. По умолчанию достаточно пропуска в одном компоненте, чтобы равенство пар не создало конфликт. В PostgreSQL 15+ с `NULLS NOT DISTINCT` пары `(7,NULL)` конфликтуют друг с другом, но `(7,NULL)` и `(8,NULL)` совместимы. Обычное `=` от этого не меняется.

## Core Examples

Посчитаем повторы как для строгой политики: группировка считает пропуски одной группой. В режиме по умолчанию конфликтовала бы лишь группа с заполненными компонентами.

<!-- check:read -->
```sql
SELECT tenant,label,count(*) AS n
FROM (VALUES (7,NULL),(7,NULL),(8,NULL),(7,'q'),(7,'q')) v(tenant,label)
GROUP BY tenant,label HAVING count(*)>1 ORDER BY tenant,label NULLS LAST;
```

```text
7 │ q │ 2
7 │ ∅ │ 2
```

```sql
BEGIN;
CREATE TABLE sandbox.labels (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant int NOT NULL, label text,
    CONSTRAINT one_label UNIQUE NULLS NOT DISTINCT(tenant,label)
);
INSERT INTO sandbox.labels(tenant,label) VALUES (7,NULL),(8,NULL);
-- Вторая пара (7,NULL) даст 23505.
ROLLBACK;
```

## Advanced Notes

Обычные `PRIMARY KEY` и `UNIQUE` создают уникальные B-tree индексы. Их нельзя заменять предварительным поиском в приложении: два клиента способны прочесть одно и то же отсутствие. Для уникальности только активных записей нужен иной механизм. По умолчанию ограничения уникальности в PostgreSQL неоткладываемые: конфликт в процессе перестановки двух значений возможен даже при корректном конечном наборе.

Читай определение и флаг проверки из `pg_constraint` через идентификатор таблицы. Для диагноза важно, что именно проверяется; имя не обязано быть глобально уникальным.

<!-- check:read -->
```sql
SELECT contype, count(*) AS n, bool_and(convalidated) AS validated
FROM pg_constraint WHERE conrelid='academy.products'::regclass
GROUP BY contype ORDER BY contype;
```

```text
c │ 3 │ t
f │ 1 │ t
n │ 10 │ t
p │ 1 │ t
```

## Hidden Pitfalls

В `CHECK` нельзя вложить подзапрос. Обход через функцию, читающую соседние строки, не поддержит инвариант при их изменении и способен сорвать восстановление дампа. Изменение логики функции само по себе не перепроверяет старые строки. Проверки времени вида `expires_at > now()` стареют в отсутствие записи.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-02) · [Документация](91-further-reading.md#sources)
