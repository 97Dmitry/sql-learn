# Позиции, типы и область сортировки

## Definitions

Совместимость требует одинакового числа полей и общего типа в каждой позиции. Имена берутся из левой выдачи. Совпадающие псевдонимы не меняют порядок сопоставления. Если у таблиц по два целых числа, перепутанные местами клиент и заказ могут пройти проверку типов.

## Core Examples

<!-- check:read -->
```sql
SELECT t.id FROM (
  (SELECT order_id AS id FROM orders ORDER BY order_id LIMIT 2)
  UNION ALL
  (SELECT payment_id FROM payments ORDER BY payment_id DESC LIMIT 2)
) AS t ORDER BY t.id;
```

```text
1
2
31
32
```

Внутри скобок выбираются кандидаты, снаружи сортируются все выбранные. У `ORDER BY` непосредственно после составного запроса допустимы выходные имена и номера, произвольное выражение требует внешней обертки.

<!-- check:read -->
```sql
SELECT 1 AS k UNION SELECT 2 INTERSECT SELECT 2 EXCEPT SELECT 1 ORDER BY k;
```

```text
2
```

<!-- check:read -->
```sql
SELECT pg_typeof(x), x FROM (SELECT NULL::bigint AS x UNION ALL SELECT NULL
                             UNION ALL SELECT 2) AS t ORDER BY x;
```

```text
bigint │ 2
bigint │ ∅
bigint │ ∅
```

## Advanced Notes

В PostgreSQL цепочка разрешается попарно. В `SELECT NULL UNION SELECT NULL UNION SELECT 1` первые две ветви состоят только из `unknown` и принимают `text`; на втором шаге целое и строковый тип не согласуются. Задай тип до первой потери информации. Домены могут свестись к базовому типу. Для дедупликации нужны операции сравнения: у `json` нет стандартного равенства, в отличие от `jsonb`.

## Hidden Pitfalls

`UNION ALL` сам по себе не гарантирует, что левый поток придет первым. Передавать порядок можно явными полями с последующей сортировкой. Для недетерминированных текстовых правил сравнения одинаковыми могут считаться разные написания; при конфликте collations выбери согласованную явно. Разность направленная, ее стороны нельзя просто поменять местами.

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-06) · [Документация](91-further-reading.md#sources)
