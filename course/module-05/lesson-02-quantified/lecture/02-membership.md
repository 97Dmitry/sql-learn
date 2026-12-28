# Пропуски по обе стороны и сравнение пар

## Core Examples

<!-- check:read -->
```sql
SELECT c.category_id,
       c.category_id NOT IN (SELECT p.category_id FROM products AS p) AS raw,
       c.category_id NOT IN (SELECT p.category_id FROM products AS p
                             WHERE p.category_id IS NOT NULL) AS known_only
FROM categories AS c ORDER BY c.category_id;
```

```text
1 │ ∅ │ t
2 │ f │ f
3 │ f │ f
4 │ f │ f
5 │ f │ f
6 │ f │ f
7 │ f │ f
8 │ f │ f
9 │ f │ f
10 │ ∅ │ t
11 │ ∅ │ t
```

Первичный ключ категории заведомо известен. Для произвольного внешнего столбца исключение пропуска только справа не определяет судьбу пропуска слева. Реши отдельно, означает ли он «не участвует», «не найден» или должен сопоставляться с другим пропуском.

## Advanced Notes

Для `ROW(a,b) IN (SELECT c,d ...)` число полей должно совпасть. При обычном равенстве пара строк явно различна, если нашлась хотя бы одна пара известных неравных полей. При отсутствии такого различия оставшийся пропуск делает равенство неизвестным, кроме случая всех известных равных полей.

<!-- check:read -->
```sql
SELECT (1,2) NOT IN (SELECT 3,NULL::int) AS known_difference,
       (1,2) NOT IN (SELECT 1,NULL::int) AS uncertain,
       (1,2) IN (SELECT 1,2) AS match;
```

```text
t │ ∅ │ t
```

## Hidden Pitfalls

Сравнение двух конструкторов строк и сравнение двух сохраненных значений именованного составного типа имеют разные правила учета пустых атрибутов в PostgreSQL. Не переноси скалярное правило про «любой пропуск справа» на многоколоночный вход. При диагностике выводи сам предикат до помещения его в `WHERE`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-02) · [Документация](91-further-reading.md#sources)
