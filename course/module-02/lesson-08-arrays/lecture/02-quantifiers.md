# Кванторы и включение

## Definitions

`x op ANY(a)` — дизъюнкция сравнений, `x op ALL(a)` — конъюнкция. `SOME` синонимично `ANY`. Речь о форме с массивом PostgreSQL; в модуле 05 появится форма с подзапросом. При строгом операторе сравнения пропуск порождает неизвестность, пока ответ не определен другим элементом.

## Core Examples

<!-- check:read -->
```sql
SELECT a, 2 = ANY(a) AS present, 2 <> ANY(a) AS differs_somewhere,
       2 <> ALL(a) AS absent, 2 > ALL(a) AS above
FROM (VALUES (1,ARRAY[1,2]),(2,ARRAY[1,NULL]),(3,ARRAY[2,NULL]),
             (4,ARRAY[]::int[]),(5,NULL)) AS v(i,a) ORDER BY i;
```

```text
{1,2} │ t │ t │ f │ f
{1,NULL} │ ∅ │ t │ ∅ │ ∅
{2,NULL} │ t │ ∅ │ f │ f
{} │ f │ f │ t │ t
∅ │ ∅ │ ∅ │ ∅ │ ∅
```

## Counterexamples and Anti-Patterns

`2 <> ANY(ARRAY[1,2])` истинно: уже есть 1. Это не отрицание членства. `NOT (2 = ANY(a))` и `2 <> ALL(a)` для стандартной пары операторов согласуются и при неизвестности, но не дают гарантированно двузначный ответ. В `WHERE` неизвестные строки не проходят.

## Syntax and Forms

`a @> b` требует присутствия каждого элемента `b` в `a`, `a <@ b` обращает направление, `a && b` проверяет хотя бы один общий элемент. Повторы не расходуют экземпляры. Обычное `=` сравнивает содержимое в порядке хранения и учитывает границы и размерность.

<!-- check:read -->
```sql
SELECT ARRAY[1,2] @> ARRAY[1,1] AS included, ARRAY[1,2] = ARRAY[2,1] AS same,
       ARRAY[NULL::int] && ARRAY[NULL::int] AS overlap_null,
       array_position(ARRAY[4,NULL,4],NULL) AS missing_at,
       array_positions(ARRAY[4,NULL,4],4) AS all_fours;
```

```text
t │ f │ f │ 2 │ {1,3}
```

## Advanced Notes

Элементы `NULL` не обеспечивают совпадение при таком включении или перекрытии. `array_position` и `array_positions` ищут в одномерном массиве по семантике `IS NOT DISTINCT FROM`, поэтому подходят для поиска `NULL`. Если совпадений нет, первая вернет пропуск, вторая — пустой массив для известного входа.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-08) · [Документация](91-further-reading.md#sources)
