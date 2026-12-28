# Интерфейс вложенной выборки

## Definitions

Производная таблица — табличный результат подзапроса в `FROM`. У него может быть любое число строк и несколько колонок. Для родительского уровня доступны только выходные имена. Внутренние таблицы, имена выражений и служебные поля скрыты, если их не вывели.

## Syntax and Forms

`FROM (SELECT a AS k, b+c AS total FROM ...) AS q`. Допустим список имен `AS q(k,total)`, который заменяет имена по позиции. Стандарт SQL требует имя производной таблицы; в PostgreSQL оставляй его для ясности и переносимости. Одинаковые имена двух полей делают ссылку на такое поле неоднозначной даже с префиксом таблицы.

## Logical Model

Новый уровень запроса вводит собственные стадии обработки. Вычисленное поле внутреннего `SELECT` становится обычным входным полем внешнего уровня и доступно в его `WHERE`. Имя таблицы соседнего элемента `FROM` этому подзапросу по умолчанию недоступно. Это иная граница, чем ссылка из подзапроса в `WHERE` на внешнюю строку.

## Core Examples

<!-- check:read -->
```sql
SELECT s.order_id, s.net, s.units
FROM (SELECT i.order_id, sum(i.quantity*i.unit_price-i.line_discount) AS net,
             sum(i.quantity) AS units
      FROM order_items AS i JOIN orders AS o USING (order_id)
      WHERE o.currency_code = 'USD' GROUP BY i.order_id) AS s
WHERE s.net > 1000 ORDER BY s.net DESC, s.order_id;
```

```text
15 │ 1569.00 │ 2
3 │ 1328.90 │ 2
```

## Counterexamples and Anti-Patterns

На внешнем уровне нельзя запросить `i.unit_price`. Если просто добавить его в группировку, промежуточный ключ изменится на `(order_id,unit_price)`, единственность по заказу будет утрачена. Псевдоним для такого результата не исправляет его детализацию.

<!-- check:read -->
```sql
SELECT round(avg(s.order_value),2) AS mean_nonempty_order,
       round(sum(s.order_value)/sum(s.units),2) AS price_per_unit
FROM (SELECT order_id, sum(quantity*unit_price-line_discount) AS order_value,
             sum(quantity) AS units FROM order_items GROUP BY order_id) AS s
JOIN orders AS o USING (order_id)
WHERE o.currency_code = 'USD';
```

```text
339.32 │ 166.46
```

Здесь одно среднее взвешивает поровну заказы с позициями, другое — физические единицы после скидки. Валюта одна на заказ, поэтому её можно проверить после свёртки по `order_id`, но обязательно до общего среднего. `avg(sum(...))` на одном уровне для обычных агрегатов недопустим. Отдельный уровень делает переход от строк к заказам проверяемым.

[Оглавление](README.md) · [Правила урока](../../../reference/module-05.md#урок-04) · [Документация](91-further-reading.md#sources)
