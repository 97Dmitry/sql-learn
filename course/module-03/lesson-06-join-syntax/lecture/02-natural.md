# Как схема незаметно меняет предикат

## Logical Model

Вчера у источников был один общий `id`. Сегодня в оба источника добавили `status` с разными предметными значениями. Повтори проверку ниже, переименовав вторую колонку справа в `payment_state` и изменив ссылку на нее.

## Core Examples

<!-- check:read -->
```sql
SELECT id, a.status AS order_state, b.status AS pay_state
FROM (VALUES (1,'paid'),(2,'new')) AS a(id,status)
NATURAL JOIN (VALUES (1,'captured'),(2,'new')) AS b(id,status)
ORDER BY id;
```

```text
2 │ new │ new
```

<!-- check:read -->
```sql
SELECT id, a.status AS order_state, b.status AS pay_state
FROM (VALUES (1,'paid'),(2,'new')) AS a(id,status)
JOIN (VALUES (1,'captured'),(2,'new')) AS b(id,status) USING (id)
ORDER BY id;
```

```text
1 │ paid │ captured
2 │ new │ new
```

## Counterexamples and Anti-Patterns

Равенство двух статусов во второй паре случайно. Внешняя форма `NATURAL LEFT JOIN` скроет промах дополненной строкой. Новое одноименное поле может также не иметь оператора равенства для данных типов. Там, где связь — постоянный договор, зафиксируй список ключей или предикат явно.

[Оглавление](README.md) · [Правила урока](../../../reference/module-03.md#урок-06) · [Документация](91-further-reading.md#sources)
