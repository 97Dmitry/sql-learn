# Состав наблюдений и допуск группы

## Definitions

Популяция отчета — строки, по которым определены его показатели. Критерий допуска группы — условие, при котором готовая группа нужна в выдаче. Вопрос «сколько всего покупок у клиентов, покупавших в феврале?» требует сохранить и январские покупки этих клиентов.

## Syntax and Forms

`FROM источник WHERE условие_строки GROUP BY ключ HAVING условие_группы`. В `HAVING` доступны ключи и агрегаты, включая не выведенные в `SELECT`. Выходное имя показателя здесь в PostgreSQL не видно. Агрегат этого же уровня в `WHERE` недопустим.

## Logical Model

Для каждого ключа вообрази ведомость со всеми оставшимися после `WHERE` фактами. Вычисли сводку и проверь допуск. Предикат по самой группе, например `sum(amount) > 1000`, нельзя честно проверить, заглянув в одну строку. Даже очень крупная строка не доказывает итог при наличии отрицательных корректировок.

## Core Examples

Требуется общая сумма всех операций на счетах, где встречалась операция от 100. Сравни базы: в первом отчете исчезнут мелкие операции подходящего счета.

<!-- check:read -->
```sql
SELECT account, count(*) AS operations, sum(amount) AS total
FROM (VALUES (1,120),(1,20),(2,60),(2,70)) AS t(account,amount)
WHERE amount >= 100 GROUP BY account ORDER BY account;
```

```text
1 │ 1 │ 120
```

<!-- check:read -->
```sql
SELECT account, count(*) AS operations, sum(amount) AS total
FROM (VALUES (1,120),(1,20),(2,60),(2,70)) AS t(account,amount)
GROUP BY account HAVING max(amount) >= 100 ORDER BY account;
```

```text
1 │ 2 │ 140
```

У счета 2 оборот 130, но нет подходящей операции. Третье условие `HAVING sum(amount) >= 100` включило бы оба счета. В бизнес-описании критичны слова «отдельная», «суммарно» и «все».

<!-- check:read -->
```sql
SELECT o.order_id, count(p.payment_id) AS tries
FROM orders AS o LEFT JOIN payments AS p USING (order_id)
GROUP BY o.order_id HAVING count(p.payment_id) <> 1
ORDER BY o.order_id;
```

```text
7 │ 0
11 │ 2
12 │ 0
15 │ 2
17 │ 0
19 │ 2
20 │ 0
21 │ 0
23 │ 2
24 │ 2
25 │ 2
29 │ 2
30 │ 0
```

## Counterexamples and Anti-Patterns

После дополнения строки пустыми полями `WHERE p.payment_id IS NOT NULL` уничтожит заказы без попыток. Последующий `HAVING count(p.payment_id) = 0` не восстановит их. Аналогично, `min(score) >= 3` при значениях `3,NULL` пропустит группу. Если нужен известный балл у каждого участника, требуется еще проверка полноты.

[Оглавление](README.md) · [Правила урока](../../../reference/module-04.md#урок-03) · [Документация](91-further-reading.md#sources)
