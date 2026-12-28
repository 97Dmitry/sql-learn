# Предикат для одной строки

## Definitions

Инвариант — свойство каждого допустимого состояния данных. Ограничение задает серверный способ его сохранить. `CHECK` проверяет выражение для вводимой или изменяемой строки. Правило для строки не превращается в правило для множества лишь потому, что оно записано в базе.

## Syntax and Forms

`столбец тип [CONSTRAINT имя] NOT NULL` и `[CONSTRAINT имя] CHECK (предикат)`. Между несколькими полями проверка читается яснее на уровне таблицы. Выбор имени полезен клиенту: имя ограничения и SQLSTATE устойчивее текста ошибки, который локализован.

## Logical Model

В `WHERE` остается только истинное. В проверке `x > 0` неизвестный `x` не дает доказательства нарушения. Модель приема такой строки — `(x > 0) IS NOT FALSE`. Два разных бизнес-правила: «сумма обязательна и положительна» и «если сумма известна, она положительна».

## Core Examples

<!-- check:read -->
```sql
SELECT x, x>0 AS predicate, (x>0) IS NOT FALSE AS passes_check,
       (x>0) IS TRUE AS survives_where
FROM (VALUES (-1),(0),(1),(NULL)) v(x) ORDER BY x NULLS LAST;
```

```text
-1 │ f │ f │ f
0 │ f │ f │ f
1 │ t │ t │ t
∅ │ ∅ │ t │ f
```

```sql
BEGIN;
CREATE TABLE sandbox.offer (
    code text PRIMARY KEY,
    fixed numeric(7,2),
    pct numeric(5,2),
    CONSTRAINT one_basis CHECK (num_nonnulls(fixed,pct)=1),
    CONSTRAINT fixed_bounds CHECK (fixed>0 AND fixed<10000),
    CONSTRAINT pct_bounds CHECK (pct>0 AND pct<=100)
);
INSERT INTO sandbox.offer VALUES ('A',2,NULL), ('B',NULL,10);
SAVEPOINT invalid_offer;
-- Отдельная проверка: INSERT INTO sandbox.offer VALUES ('C',NULL,NULL);
-- После ожидаемой ошибки 23514: ROLLBACK TO invalid_offer;
SELECT code, fixed, pct FROM sandbox.offer ORDER BY code;
ROLLBACK;
```

## Counterexamples and Anti-Patterns

Условие `fixed>0 OR pct>0` пропустит пару `(NULL,NULL)` и две положительные суммы. Проверка числа заполненных полей отвечает за форму, границы отвечают за значения. В PostgreSQL специальное `numeric 'NaN'` больше обычных чисел: одного нижнего предела недостаточно для денежных величин.

<!-- check:read -->
```sql
SELECT x, x>0 AS positive, x BETWEEN 0.01 AND 100 AS in_band
FROM (VALUES (1::numeric),('NaN'::numeric)) v(x) ORDER BY x;
```

```text
1 │ t │ t
NaN │ t │ f
```

## Hidden Pitfalls

Не закладывай порядок срабатывания нескольких проверок в бизнес-ответ. Для воспроизведения дефекта нарушай за раз одно правило. `23502` — обязательность, `23514` — `CHECK`, `23505` — уникальность. Начиная с PostgreSQL 18 табличные `NOT NULL` видны в `pg_constraint` как `contype='n'`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-02) · [Документация](91-further-reading.md#sources)
