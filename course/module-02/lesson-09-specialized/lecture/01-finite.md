# Булево решение и перечисление состояний

## Definitions

`boolean` представляет истину и ложь; SQL-пропуск добавляет неизвестность в выражениях. Пиши `TRUE`, `FALSE`, `NULL::boolean`. PostgreSQL при вводе допускает также строки `yes/no`, `on/off`, `1/0`, однозначные префиксы, без различения регистра и с краевыми пробелами. Это правила ввода типа, а не автоматическое превращение любого числа в условие.

## Core Examples

<!-- check:read -->
```sql
SELECT b, b IS TRUE AS permit, b IS NOT FALSE AS no_objection, NOT b AS denied
FROM (VALUES (1,'on'::boolean),(2,'0'),(3,NULL)) AS v(i,b) ORDER BY i;
```

```text
t │ t │ t │ f
f │ f │ f │ t
∅ │ f │ t │ ∅
```

## Syntax and Forms

Учебное объявление `CREATE TYPE sandbox.stage AS ENUM ('new','review','done')` читаем без выполнения. В этом типе `new < review < done`, хотя алфавитный порядок другой. Регистр и пробелы метки значимы. Разные перечисления даже с одинаковыми метками — разные типы. `enum_range(NULL::sandbox.stage)` выдает упорядоченные метки уже существующего типа.

<!-- check:read -->
```sql
SELECT label, process_order FROM (VALUES (1,'new'),(2,'review'),(3,'done'))
     AS states(process_order,label) ORDER BY label COLLATE "C";
```

```text
done │ 3
new │ 1
review │ 2
```

## Logical Model

Текстовый порядок вывел `done` первым. При сравнении перечисления PostgreSQL использует его порядок, при приведении к тексту это свойство исчезает. Внутреннее устройство каталогов `pg_enum` и `pg_type` не дает оснований упорядочивать по OID вручную.

## Counterexamples and Anti-Patterns

Перечисление не проверяет допустимость перехода из предыдущего состояния. Метки можно добавлять и переименовывать; удалить старую или переупорядочить имеющиеся существенно сложнее. Если каждому состоянию нужна дата действия или перевод на несколько языков, полезнее отдельный справочник с ключом.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-09) · [Документация](91-further-reading.md#sources)
