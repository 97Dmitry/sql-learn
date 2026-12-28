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

## Ограничения денежной суммы

В PostgreSQL `numeric(4,2)` означает для конечных сумм до двух разрядов слева от точки и два справа. Точность ограничивает представимое значение. Она не резервирует четыре байта. Для `numeric` хранятся группы по четыре десятичные цифры (по два байта) и служебная информация; ведущие и конечные нулевые группы не занимают место как значащие цифры. Масштаб результата может сохранять нули при выводе. Аналогично ограничение `varchar(3)` из [08.01](../../../module-08/lesson-01-insert/lecture/02-values.md#присвоение-и-явное-приведение) измеряется в символах, размер записи зависит и от кодировки. Затраты на заголовки и выравнивание рассматриваются в [11.01](../../../module-11/lesson-01-heap-pages/lecture/02-toast.md).

Допустимы только суммы от 0 до 99.99 в оговорённой валюте. Сравним два условия **после** приведения к типу столбца.

<!-- check:read -->
```sql
SELECT raw, stored, stored >= 0 AS nonnegative,
       stored BETWEEN 0 AND 99.99 AS in_bounds
FROM (VALUES (1, 0.005), (2, -0.004), (3, 'NaN'::numeric)) v(n,raw)
CROSS JOIN LATERAL (SELECT raw::numeric(4,2) AS stored) p
ORDER BY n;
```

```text
0.005 │ 0.01 │ t │ t
-0.004 │ 0.00 │ t │ t
NaN │ NaN │ t │ f
```

`amount numeric(4,2) NOT NULL CHECK (amount BETWEEN 0 AND 99.99)` защищает **сохранённую** сумму. PostgreSQL разрешает `NaN` даже в таком типе с заданной точностью и считает его больше любого конечного числа; одна нижняя граница его пропустит. `NOT NULL` нужен отдельно: при `NULL` результат сравнения неизвестен.

Если договор запрещает присылать отрицательные суммы или доли копейки, проверка после округления запоздает. Например, для входного `numeric` без заданного масштаба можно потребовать `NOT NULL`, допустимые границы и `raw = round(raw, 2)` до записи. Это проверяет **значение**: `1.230` и `1.23` равны. Ограничение на число знаков в исходном сообщении проверяют на исходном тексте.

## Counterexamples and Anti-Patterns

`DEFAULT pieces * grams` не связывает столбцы: в PostgreSQL ссылка на другой столбец в таком выражении запрещена. Аналогично попытка написать в `total_g` произвольное число, даже правильное, нарушит контракт. В DML разрешено специальное слово `DEFAULT`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-01) · [Документация](91-further-reading.md#sources)
