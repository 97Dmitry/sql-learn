# Справка: семантика NULL

Быстрый lookup по поведению `NULL`. Только правила и таблицы; объяснения — по ссылкам.

**Канон — файлы лекций.** Эта карточка производная: при расхождении верить лекции и сообщить о расхождении.

---

## Что такое NULL
`NULL` — не значение, а его отсутствие. Он не равен ничему, включая самого себя, и несравним: любое сравнение с ним дает `UNKNOWN`, а не `TRUE`/`FALSE`.

| Выражение | Результат |
| --- | --- |
| `NULL = NULL` | `UNKNOWN` |
| `NULL <> 5` | `UNKNOWN` |
| `NULL IS NULL` | `TRUE` |
| `NULL IS NOT DISTINCT FROM NULL` | `TRUE` |

`WHERE` пропускает строку **только** при `TRUE`. `UNKNOWN` отбрасывается наравне с `FALSE` — в этом источник большинства ловушек ниже.

→ [разбор](../module-01/lesson-02-where-null/lecture/01-where-and-null.md#where-и-трехзначная-логика)

## Трехзначная логика
### AND
| | `TRUE` | `FALSE` | `UNKNOWN` |
| --- | --- | --- | --- |
| **`TRUE`** | `TRUE` | `FALSE` | `UNKNOWN` |
| **`FALSE`** | `FALSE` | `FALSE` | `FALSE` |
| **`UNKNOWN`** | `UNKNOWN` | `FALSE` | `UNKNOWN` |

### OR
| | `TRUE` | `FALSE` | `UNKNOWN` |
| --- | --- | --- | --- |
| **`TRUE`** | `TRUE` | `TRUE` | `TRUE` |
| **`FALSE`** | `TRUE` | `FALSE` | `UNKNOWN` |
| **`UNKNOWN`** | `TRUE` | `UNKNOWN` | `UNKNOWN` |

- `FALSE AND UNKNOWN` → `FALSE`: ложь одной части решает исход.
- `TRUE OR UNKNOWN` → `TRUE`: истина одной части решает исход.
- `NOT UNKNOWN` → `UNKNOWN`, а **не** `TRUE`.
- `OR` сам по себе строку с `NULL` не спасает — только честный `TRUE` в какой-то ветви.

→ [разбор](../module-01/lesson-02-where-null/lecture/02-compound.md#трехзначная-логика-в-составных-условиях)

## Отрицание не дополняет выборку
`WHERE cond` и `WHERE NOT cond` вместе **не** покрывают таблицу: строки с `NULL` не попадают ни туда, ни туда.

| Запись | Что вернет |
| --- | --- |
| `col <> value` | известные значения, не равные `value`; `NULL`-строки уходят |
| `NOT (col > value)` | то же: `NULL`-строки уходят |
| `col IS DISTINCT FROM value` | все, кроме `value`, **включая** `NULL`-строки |
| `col <> value OR col IS NULL` | то же самое, длиннее |
| `x NOT IN (..., NULL, ...)` | при обычном скалярном сравнении нет `TRUE`: совпадение даёт `FALSE`, иначе `UNKNOWN` |

Выбор записи — это выбор бизнес-смысла: нужна ли в ответе группа «значение неизвестно».

→ [разбор](../module-01/lesson-02-where-null/lecture/02-compound.md#not-и-null) · [`IS DISTINCT FROM`](../module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md)

## NULL в вычисляемых колонках
Операторы строгие: один `NULL` в выражении обнуляет результат целиком, вместе с известными частями.

| Выражение | Результат |
| --- | --- |
| `'a' \|\| NULL \|\| 'b'` | `NULL` |
| `concat('a', NULL, 'b')` | `'ab'` — функция игнорирует `NULL` |
| `price - cost_price` при `cost_price IS NULL` | `NULL`, а не `price` |
| `CASE` без `ELSE`, ни одна ветка не совпала | `NULL` |
| `CASE x WHEN NULL THEN ...` | никогда не срабатывает: сравнение через `=` |

Ветку для отсутствующего значения пишут явно: `CASE WHEN col IS NULL THEN ... ELSE col END`.

Ошибки не будет — будет пустая ячейка в отчете. Под `DISTINCT` все такие строки схлопнутся в одну.

→ [разбор](../module-01/lesson-01-select-core/lecture/03-select-expressions.md#null-в-вычисляемых-выражениях)

## NULL при дедупликации и сортировке
| Контекст | Поведение |
| --- | --- |
| `SELECT DISTINCT` | несколько `NULL` схлопываются в одну строку: сравнение идет по `IS NOT DISTINCT FROM` |
| `DISTINCT ON (k)` | все строки с `NULL` в ключе образуют **одну** группу |
| `ORDER BY` | место `NULL` задается отдельным правилом → [карточка «сортировка»](ordering.md#null-в-сортировке) |

Одна `NULL`-строка в результате `DISTINCT` не означает один `NULL` в источнике.

→ [разбор](../module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md)

## Когда об этом можно не думать
Если колонка объявлена `NOT NULL`, трехзначная логика по ней не возникает и `<>` ведет себя привычно.

Проверять по `\d table` в `psql`, а не по выдаче: nullable-колонка, в которой сейчас нет пропусков, дает точно такую же чистую выдачу.

→ [разбор](../module-01/lesson-02-where-null/lecture/02-compound.md#когда-на-это-можно-не-смотреть)
