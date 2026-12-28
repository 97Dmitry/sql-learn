# Происхождение значения

## Definitions

В определении таблицы различай область допустимых значений (тип и ограничения), источник при отсутствии поля (`DEFAULT`), механизм выдачи номера (`IDENTITY`) и зависимость вычисляемого столбца от этой же строки (`GENERATED ... AS (выражение)`). Отдельно определи, что идентифицирует факт. Два мешка одного веса могут быть разными отправлениями.

## Syntax and Forms

`CREATE TABLE схема.имя (столбец тип [DEFAULT выражение] [ограничения], …)`. У `numeric(p,s)` округление до масштаба предшествует проверке допустимого целого разряда. Для массы в целых граммах подходит целый тип; умножение двух `integer` может переполниться до присвоения `bigint`, поэтому расширяй один операнд до вычисления.

## Core Examples

Прогноз веса при предельных исходных данных:

<!-- check:read -->
```sql
SELECT pieces, grams, pieces::bigint * grams AS total_g
FROM (VALUES (2,150), (100000,50000)) AS m(pieces,grams)
ORDER BY pieces;
```

```text
2 │ 150 │ 300
100000 │ 50000 │ 5000000000
```

```sql
BEGIN;
CREATE TABLE sandbox.parcel (
    parcel_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    registered_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    pieces integer NOT NULL CHECK (pieces > 0),
    grams integer NOT NULL CHECK (grams > 0),
    total_g bigint GENERATED ALWAYS AS (pieces::bigint * grams) STORED,
    label text DEFAULT 'ожидает'
);
INSERT INTO sandbox.parcel(pieces,grams,label)
VALUES (2,150,DEFAULT), (3,80,NULL)
RETURNING parcel_id,pieces,total_g,label;
UPDATE sandbox.parcel SET pieces=4 WHERE grams=150
RETURNING parcel_id,total_g;
ROLLBACK;
```

## Logical Model

Для новой таблицы со стандартным стартом в чистом опыте ожидай массы 300 и 240, метку и пропуск. Обновление меняет первую массу на 600. Уже записанная метка не переоценивается при изменении количества; явное `SET label=DEFAULT` применит действующее умолчание. `CURRENT_TIMESTAMP` привязан к началу транзакции, поэтому равные отметки не задают порядок событий.

## Counterexamples and Anti-Patterns

`DEFAULT pieces * grams` не связывает столбцы: в PostgreSQL ссылка на другой столбец в таком выражении запрещена. Аналогично попытка написать в `total_g` произвольное число, даже правильное, нарушит контракт. В DML разрешено специальное слово `DEFAULT`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-01) · [Документация](91-further-reading.md#sources)
