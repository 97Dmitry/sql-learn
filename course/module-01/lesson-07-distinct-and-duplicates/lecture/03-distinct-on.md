# DISTINCT ON

[← Оглавление лекции](README.md) · [← DISTINCT](02-distinct.md) · [IS DISTINCT FROM →](04-is-distinct-from.md)

---

## Definitions
`DISTINCT ON (выражения)` оставляет **первую строку** каждой группы, где группа определяется значениями перечисленных выражений.

Ключевое отличие от plain `DISTINCT`:

| | Ключ уникальности | Что попадает в результат |
| --- | --- | --- |
| `DISTINCT` | весь `SELECT`-список | по одному экземпляру каждой различимой строки |
| `DISTINCT ON (k)` | только `k` | по одной **целой строке** на каждое значение `k`, с любыми остальными колонками |

То есть `DISTINCT ON` умеет то, чего plain `DISTINCT` не умеет в принципе: вернуть колонки, которые не участвуют в определении уникальности. Именно поэтому им решают задачи вида «последняя цена по каждому товару», «текущий статус по каждому заказу», «основной адрес по каждому пользователю».

## Syntax and Forms

```sql
SELECT DISTINCT ON (key_expression [, ...])
    select_list
FROM source
WHERE condition
ORDER BY key_expression [, ...], tie_breaker_expression [, ...];
```

Слово «первую» в определении имеет смысл только при заданном порядке, поэтому `ORDER BY` здесь не только оформляет результат, но и входит в постановку задачи.

## Logical Model
Практическая модель из трех шагов:

1. Отобрать строки-кандидаты (`FROM`, `WHERE`).
2. Отсортировать их по `ORDER BY` так, чтобы нужная строка оказалась первой внутри своей группы.
3. Оставить по первой строке каждой группы, остальные отбросить.

Сравни с осью из [01-duplicates-and-projection.md](01-duplicates-and-projection.md): у plain `DISTINCT` сортировка идет **после** дедупликации и не влияет на то, какие строки в ней уцелеют. У `DISTINCT ON` сортировка идет **до** и определяет состав ответа напрямую.

## Core Examples

### Последняя запись на каждый ключ
В `academy.price_history` 17 строк, относящихся к 8 товарам из 18. У некоторых есть одна запись, у других несколько. Журнал неполный: последняя известная цена в нём может отличаться от сегодняшней `products.price`. В выводе ниже время показано в UTC.

<!-- check:read -->
```sql
SELECT DISTINCT ON (product_id)
    product_id,
    valid_from,
    price
FROM academy.price_history
ORDER BY product_id, valid_from DESC, price_history_id DESC;
```

```text
1 │ 2024-01-14 18:00:00+00 │ 899.00
2 │ 2024-02-29 18:00:00+00 │ 1299.00
3 │ 2024-01-31 18:00:00+00 │ 25.50
7 │ 2024-02-09 18:00:00+00 │ 320.00
10 │ 2024-03-19 18:00:00+00 │ 315.00
12 │ 2024-03-19 18:00:00+00 │ 325.00
14 │ 2024-02-29 18:00:00+00 │ 15.00
18 │ 2024-03-04 18:00:00+00 │ 129.90
```

Для каждого `product_id` первой идёт строка с самым поздним `valid_from`. Если таких строк несколько, здесь выбрана версия с большим `price_history_id`. Это правило примера: сам по себе идентификатор не гарантирует порядок фиксации изменений.

### Строка по правилу приоритета
Правило выбора не обязано быть «самая свежая». В `ORDER BY` можно выразить любой порядок приоритета:

```sql
SELECT DISTINCT ON (user_id)
    user_id,
    address_id,
    city,
    is_primary,
    created_at
FROM academy.addresses
ORDER BY user_id, is_primary DESC, created_at DESC, address_id DESC;
```

Здесь сформулировано: основной адрес важнее неосновного (`is_primary DESC`, потому что `FALSE < TRUE`), при равенстве — более новый (`created_at DESC`), при полном равенстве — с большим `address_id`. Результат — по одному адресу на пользователя, а не список уникальных пользователей.

Направление каждого ключа выводится из порядка его типа, а не из слова «важнее» в постановке: «основной адрес важнее» дает `is_primary DESC`, а «неархивный товар важнее» — наоборот, `is_archived` без `DESC`, потому что приоритетным здесь оказывается меньшее значение флага. Полная таблица порядка по типам — [урок 01.05](../../lesson-05-ordering/lecture/01-order-by.md#порядок-значений-внутри-типа). Внутри `DISTINCT ON` цена ошибки выше, чем в обычной сортировке: перепутанное направление не переставляет строки местами, а меняет то, какая строка вообще попадет в ответ.

## Правило левого префикса ORDER BY
В PostgreSQL прежде первого постороннего выражения сортировки должны встретиться все выражения `DISTINCT ON (...)`. Например, такая перестановка запрещена:

```sql
SELECT DISTINCT ON (product_id)
    product_id, valid_from, price
FROM academy.price_history
ORDER BY valid_from DESC, product_id;
```

```text
ERROR:  SELECT DISTINCT ON expressions must match initial ORDER BY expressions
```

Если строки каждой группы идут подряд, достаточно оставить первую из них. PostgreSQL проверяет выражения, даже если на текущих данных другие ключи случайно дают такой же порядок.

Для составного ключа `DISTINCT ON (a, b)` в PostgreSQL 18:

- `ORDER BY b, a, v DESC` допустим: перестановка внутри начального набора меняет порядок групп, `v` задаёт приоритет внутри группы;
- `ORDER BY b, v, a` отвергается: `v` прерывает начальный набор до `a`;
- `ORDER BY b` принимается: список оборвался без чужого выражения. Группы по-прежнему определены парой `(a, b)`, но порядок внутри группы не задан. На такое сокращение лучше не полагаться.

Проверь три формы на одном входе, меняя только последнюю строку:

```sql
SELECT DISTINCT ON (a, b) a, b, v
FROM (VALUES (1, 1, 0), (1, 1, 2), (1, 2, 1)) AS t(a, b, v)
ORDER BY b, a, v DESC;
```

В первой форме в группе `(1, 1)` гарантированно останется `2`, в третьей допустимо и `0`. Один запуск третьей формы не доказывает никакого предпочтения.

### Правило про выражения, а не про направление
Совпадать должны сами выражения. Направление сортировки ключа и размещение `NULL` свободны:

```sql
-- корректно: ключ price стоит первым, направление любое
SELECT DISTINCT ON (price)
    price, product_id, product_name, rating
FROM academy.products
ORDER BY price DESC, rating DESC NULLS LAST, product_id;
```

```text
  price  | product_id |   product_name   | rating
---------+------------+------------------+--------
 1299.00 |          2 | Aster 15 Pro     |   4.90
  899.00 |          1 | Aster 13         |   4.70
  320.00 |          7 | Ergo Chair       |   4.60
  199.00 |         11 | ViewMax 24       |   4.55
  129.90 |         18 | Capsule SSD      |   4.90
  ...
```

Для одного выражения группировки при явной сортировке оно идёт первым.

### Следствие: итоговая сортировка не свободна
`ORDER BY` при `DISTINCT ON` делает две работы сразу — выбирает выжившую строку и задает порядок вывода. Пока итог нужно сортировать по тому же ключу, все сходится: достаточно выбрать направление. Если же итог нужен по **другому** полю, в одном запросе это невозможно, нужен подзапрос:

```sql
SELECT *
FROM (
    SELECT DISTINCT ON (product_id) product_id, valid_from, price
    FROM academy.price_history
    ORDER BY product_id, valid_from DESC, price_history_id DESC
) t
ORDER BY price DESC;
```

Подзапросы — тема более позднего урока, и в текущей практике они запрещены. Задания сформулированы так, что сортировка итога всегда начинается с ключа `DISTINCT ON`.

## Tie-breaker и детерминизм
Если две строки делят первое место в группе по всему `ORDER BY`, PostgreSQL может выбрать любую из них. Даже если на экране строки выглядят одинаково, выбор конкретной исходной записи не определён. Ничья ниже первого места не влияет на выбор победителя.

На стенде это не гипотетическая ситуация. У товара `product_id = 10` две записи цены с одинаковым `valid_from`:

```text
 price_history_id | product_id |       valid_from       |  price  |      change_reason
------------------+------------+------------------------+---------+--------------------------
               10 |         10 | 2024-03-19 18:00:00+00 |  320.00 | Monitor week promo
               16 |         10 | 2024-03-19 18:00:00+00 |  315.00 | Late same-day correction
```

```sql
-- недетерминированно для product_id = 10: обе записи равны по ORDER BY
SELECT DISTINCT ON (product_id) product_id, valid_from, price
FROM academy.price_history
ORDER BY product_id, valid_from DESC;
```

Добавление уникального tie-breaker закрывает вопрос:

```sql
ORDER BY product_id, valid_from DESC, price_history_id DESC   -- победит 315.00
ORDER BY product_id, valid_from DESC, price_history_id ASC    -- победит 320.00
```

Оба варианта детерминированы, но отвечают на разные вопросы. У товара `10` большему идентификатору соответствует меньшая цена. У товара `12` в тот же момент у записи `12` цена `320.00`, у записи `17` — `325.00`. Замена порядка версий выбором меньшей цены случайно сработает только в первом случае.

То же самое в адресах. У пользователя `user_id = 12` два адреса, оба неосновные, с одинаковым `created_at`:

```text
ORDER BY user_id, is_primary DESC, created_at DESC                    -> ничья
ORDER BY user_id, is_primary DESC, created_at DESC, address_id DESC   -> address_id 18, Tyumen
ORDER BY user_id, is_primary DESC, created_at DESC, address_id ASC    -> address_id 17, Omsk
```

Практическое правило: правило приоритета из постановки задает бизнес-смысл, но не гарантирует уникальность. Для однозначного выбора строки достаточно, чтобы ни одна другая строка группы не делила с ней первое место по всему набору ключей. Уникальный идентификатор в конце — один из способов. Если пара `(источник, номер версии)` уникальна внутри группы, каждый компонент в отдельности может повторяться.

## NULL в ORDER BY определяет состав ответа
Из урока 01.05: по умолчанию `ASC` дает `NULLS LAST`, а `DESC` — `NULLS FIRST`. Внутри `DISTINCT ON` начало группы — это и есть выживший, поэтому размещение `NULL` перестает быть вопросом порядка и становится вопросом **содержания** ответа.

```sql
-- "последняя попытка оплаты по заказу"
SELECT DISTINCT ON (order_id) order_id, payment_id, payment_status, paid_at
FROM academy.payments
WHERE order_id IN (11, 15)
ORDER BY order_id, paid_at DESC;
```

```text
 order_id | payment_id | payment_status |        paid_at
----------+------------+----------------+------------------------
       11 |         10 | failed         |
       15 |         15 | captured       | 2024-04-04 03:20:00+00
```

У заказа 11 две попытки: `payment_id = 11` со статусом `captured` и датой оплаты и `payment_id = 10` со статусом `failed` и `paid_at IS NULL`. При `paid_at DESC` строка без даты встает первой и выигрывает группу.

```sql
ORDER BY order_id, paid_at DESC NULLS LAST, payment_id DESC;
```

```text
 order_id | payment_id | payment_status |        paid_at
----------+------------+----------------+------------------------
       11 |         11 | captured       | 2024-03-24 08:20:00+00
       15 |         15 | captured       | 2024-04-04 03:20:00+00
```

Формулируй это про себя так: **`NULLS FIRST` внутри группы означает «строка без значения считается лучшей»**. Иногда это именно то, что нужно, но чаще — нет.

Тот же механизм в формулировках вида «товар без рейтинга считается худшим». На стенде два товара называются `Orbit Mouse`, и у одного из них рейтинга нет:

```sql
-- rating DESC: побеждает product_id = 4, у которого рейтинга нет
SELECT DISTINCT ON (product_name) product_name, product_id, is_archived, rating
FROM academy.products
WHERE product_name = 'Orbit Mouse'
ORDER BY product_name, is_archived, rating DESC;

-- rating DESC NULLS LAST: побеждает product_id = 3 с рейтингом 4.10
SELECT DISTINCT ON (product_name) product_name, product_id, is_archived, rating
FROM academy.products
WHERE product_name = 'Orbit Mouse'
ORDER BY product_name, is_archived, rating DESC NULLS LAST, product_id;
```

## Advanced Notes

### Ключ не обязан быть в SELECT-списке
В отличие от plain `DISTINCT`, выражения `DISTINCT ON` могут отсутствовать в выводе:

```sql
SELECT DISTINCT ON (product_id) valid_from, price
FROM academy.price_history
ORDER BY product_id, valid_from DESC, price_history_id DESC;
```

Запрос корректен и вернет 8 строк. Но результат при этом теряет ключ, по которому был построен, и обычно это дефект контракта вывода, а не находка.

### DISTINCT ON без ORDER BY
Синтаксически это разрешено:

```sql
SELECT DISTINCT ON (product_id) product_id, price
FROM academy.price_history;
```

Запрос выполнится и вернет по одной строке на товар, но **какая** это будет строка — не определено. Считай эту форму пригодной только для черновой разведки данных, а не для ответа.

### Почему не LIMIT 1
`LIMIT 1` отсекает одну строку от всего результата, а не от каждой группы:

```sql
-- одна строка на весь запрос
SELECT order_id, payment_id, paid_at
FROM academy.payments
ORDER BY paid_at DESC NULLS LAST
LIMIT 1;
```

`DISTINCT ON` возвращает столько строк, сколько разных значений ключа. Это разные постановки: «последняя оплата вообще» и «последняя оплата по каждому заказу».

### Ключ может быть выражением
В `DISTINCT ON (...)` допустимы не только колонки:

```sql
SELECT DISTINCT ON (lower(city)) lower(city) AS city_key, address_id, created_at
FROM academy.addresses
ORDER BY lower(city), created_at DESC, address_id DESC;
```

Правило левого префикса при этом требует, чтобы в `ORDER BY` стояло **то же самое** выражение, а не похожее.

### Диалект
`DISTINCT ON` не входит в стандарт SQL — это расширение PostgreSQL. В переносимом коде ту же задачу решают оконные функции, и это отдельная тема. Знать `DISTINCT ON` нужно как диалектную, но очень удобную конструкцию: в PostgreSQL она заметно короче альтернатив. Сравнение по стоимости выполнения — отдельная тема более позднего модуля, и без замеров такие утверждения делать не стоит.

**Сводка правил одной страницей** — карточка [«Дедупликация»](../../../reference/deduplication.md).

---

[← Оглавление лекции](README.md) · [← DISTINCT](02-distinct.md) · [IS DISTINCT FROM →](04-is-distinct-from.md)
