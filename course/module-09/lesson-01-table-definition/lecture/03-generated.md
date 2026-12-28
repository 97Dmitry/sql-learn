# Хранимое и виртуальное вычисление

## Syntax and Forms

`поле тип GENERATED ALWAYS AS (выражение) [VIRTUAL | STORED]`. До версии 18 PostgreSQL поддерживал только хранимый вариант и требовал `STORED`. Выбор зависит от частоты чтений, цены записи и места. У обоих вычислений выражение использует только неизменяемые операции, без подзапросов и ссылок на другие вычисляемые столбцы. Для виртуальных действуют дополнительные ограничения на пользовательские типы и функции, включая неявные вызовы.

## Core Examples

Сначала прочитай фактическую схему. Для опыта повтори запрос до отката, подставив `sandbox` и `parcel`. В `information_schema.columns` проверяй `is_identity`, `identity_generation`, `is_generated`, `generation_expression`, `column_default`, `is_nullable` и параметры точности по отдельности.

<!-- check:read -->
```sql
SELECT column_name, data_type, is_nullable, is_identity, is_generated,
       column_default IS NOT NULL AS has_default
FROM information_schema.columns
WHERE table_schema='academy' AND table_name='products'
  AND column_name IN ('product_id','price','rating','status')
ORDER BY ordinal_position;
```

```text
product_id │ bigint │ NO │ YES │ NEVER │ f
price │ numeric │ NO │ NO │ NEVER │ f
rating │ numeric │ YES │ NO │ NEVER │ f
status │ text │ NO │ NO │ NEVER │ t
```

## Counterexamples and Anti-Patterns

Возраст от сегодняшней даты меняется даже у неизменной строки. `CURRENT_DATE` недопустим в таком выражении. Для отчета вычисляй возраст на переданную дату, а для юридического снимка фиксируй и дату расчета, и входные факты. Значения полей из других таблиц потребуют запроса или пересмотра модели.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-01) · [Документация](91-further-reading.md#sources)
