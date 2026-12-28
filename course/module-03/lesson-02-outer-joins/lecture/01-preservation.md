# Сохраняемая сторона и место фильтра

## Definitions

Внешнее соединение возвращает совпадения и дополняет результат строками без совпадения с сохраняемой стороны. У добавленной строки все выражения, читающие непосредственно столбцы отсутствующего партнера, видят SQL-`NULL`, даже когда в таблице столбец `NOT NULL`.

## Syntax and Forms

`A LEFT [OUTER] JOIN B ON …` сохраняет `A`. `A RIGHT JOIN B ON …` сохраняет `B`; запись с перестановкой сторон и `LEFT` эквивалентна при том же предикате и явно согласованном списке вывода. `FULL` сохраняет обе стороны.

## Logical Model

Возьми одного клиента с двумя просроченными счетами. Если партнером считается только оплаченный счет, подходящих пар ноль: клиент получает одну дополненную строку. Если подходят оба, а оплаченные нужны после соединения, из двух пар фильтр удалит обе. Повторного дополнения после `WHERE` нет.

## Core Examples

<!-- check:read -->
```sql
SELECT o.order_id, p.payment_id, p.payment_status
FROM orders AS o
LEFT JOIN payments AS p
  ON p.order_id = o.order_id AND p.payment_status = 'captured'
WHERE o.order_id IN (7, 11, 15, 16)
ORDER BY o.order_id, p.payment_id;
```

```text
7 │ ∅ │ ∅
11 │ 11 │ captured
15 │ 14 │ captured
15 │ 15 │ captured
16 │ ∅ │ ∅
```

<!-- check:read -->
```sql
SELECT o.order_id, p.payment_id, p.payment_status
FROM orders AS o
LEFT JOIN payments AS p ON p.order_id = o.order_id
WHERE o.order_id IN (7, 11, 15, 16)
  AND p.payment_status = 'captured'
ORDER BY o.order_id, p.payment_id;
```

```text
11 │ 11 │ captured
15 │ 14 │ captured
15 │ 15 │ captured
```

## Counterexamples and Anti-Patterns

Дописать к последнему фильтру `OR p.payment_id IS NULL` (в скобках вокруг дизъюнкции) помогает только заказам вообще без платежей. Заказ с единственным неподходящим платежом уже получил реальную пару. Обратная ловушка: `ON ... AND o.order_status = 'paid'` сохранит и прочие заказы, но без платежей.

## Advanced Notes

Условие справа в `WHERE` устраняет дополненные строки, если на них оно никогда не истинно. `p.paid_at IS NULL` может быть истинно. Следующий внутренний `JOIN` по правому ключу с обычным `=` тоже отсечет пропуски. Для сохранения основной строки иногда требуется сначала определить составной правый источник в скобках.

[Оглавление](README.md) · [Правила урока](../../../reference/module-03.md#урок-02) · [Документация](91-further-reading.md#sources)
