# Свидетель и антисоединение

## Definitions

Полусоединение возвращает каждую входную строку слева, у которой есть хотя бы один подходящий партнер. Антисоединение возвращает строки, для которых его нет. Оба сохраняют исходные повторы слева и не добавляют повторов из-за числа свидетелей справа.

## Syntax and Forms

`WHERE [NOT] EXISTS (SELECT 1 FROM ... AS r WHERE r.k = l.k AND ...)`. Ссылка `l.k` связывает внутренний запрос с определенной строкой внешнего. `1` лишь обозначает несущественность значения поля в такой простой проверке.

## Logical Model

Для каждой входной строки ищи свидетеля, для которого условие действительно истинно. Неизвестность внутри фильтра не образует свидетеля. Внешний оператор выдаст только истину или ложь. Имена разрешаются от ближнего уровня к внешнему; если поле существует внутри, неуточненная ссылка может затенить внешний ключ.

## Core Examples

<!-- check:read -->
```sql
SELECT o.order_id,
       EXISTS (SELECT 1 FROM payments AS p WHERE p.order_id=o.order_id) AS tried,
       NOT EXISTS (SELECT 1 FROM payments AS p WHERE p.order_id=o.order_id
                   AND p.payment_status='failed') AS no_failure
FROM orders AS o WHERE o.order_id IN (7,11,15) ORDER BY o.order_id;
```

```text
7 │ f │ t
11 │ t │ f
15 │ t │ t
```

<!-- check:read -->
```sql
SELECT l.n, l.k,
       EXISTS (SELECT 1 FROM (VALUES (1),(NULL)) AS r(k) WHERE r.k=l.k) AS normal,
       EXISTS (SELECT 1 FROM (VALUES (1),(NULL)) AS r(k)
               WHERE r.k IS NOT DISTINCT FROM l.k) AS matches_missing
FROM (VALUES (1,1),(2,1),(3,NULL)) AS l(n,k) ORDER BY l.n;
```

```text
1 │ 1 │ t │ t
2 │ 1 │ t │ t
3 │ ∅ │ f │ t
```

## Counterexamples and Anti-Patterns

`p.order_id = p.order_id` при известном ключе всегда истинно и снимает связь с внешним заказом. `EXISTS (SELECT count(*) FROM payments WHERE false)` тоже истинно: общий счет вернул одну строку. Значение счетчика равно нулю, но само наличие строки не оспаривается.

<!-- check:read -->
```sql
SELECT EXISTS (SELECT NULL) AS one_null,
       EXISTS (SELECT count(*) FROM payments WHERE false) AS one_zero,
       EXISTS (SELECT 1 FROM payments WHERE false) AS no_witness;
```

```text
t │ t │ f
```

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-03) · [Документация](91-further-reading.md#sources)
