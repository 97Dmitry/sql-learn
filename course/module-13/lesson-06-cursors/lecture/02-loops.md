# Обработка на стороне сервера

## Definitions

Переменная `refcursor` содержит имя портала. Открытие `OPEN c FOR SELECT …` фиксирует значения параметров запроса на этот момент, `FETCH c INTO r` передает одну строку; проверь `FOUND`, затем `CLOSE c`. Возврат `refcursor` не продлевает время жизни обычного портала, клиенту нужна та же открытая транзакция.

```sql
DO $read$
DECLARE r record; v_total numeric := 0;
BEGIN
  FOR r IN SELECT i.quantity,i.unit_price FROM academy.order_items i
           WHERE i.order_id=11 ORDER BY i.order_item_id LOOP
    v_total := v_total + r.quantity*r.unit_price;
  END LOOP;
  RAISE NOTICE 'до скидок: %', v_total;
END;
$read$;
```

Тот же счетчик при обязательных `quantity,unit_price` проще вычислить агрегатом. На пустом входе начальное значение цикла равно нулю; у суммы оно другое. Для необязательных полей заново определи политику распространения неизвестного значения.

## Core Examples

<!-- check:read -->
```sql
SELECT v.id,coalesce(sum(i.quantity*i.unit_price),0) AS gross
FROM (VALUES (11),(-1)) v(id) LEFT JOIN order_items i ON i.order_id=v.id
GROUP BY v.id ORDER BY v.id;
```

```text
-1 │ 0
11 │ 155.40
```

## Hidden Pitfalls

Цикл оправдан при действительно последовательной зависимости или интерактивном чтении. Для независимой массовой поправки вырази ее как одно изменение множества. Сравни триггеры уровня команды и границу отказа: механическая замена цикла способна изменить эффект. В процедуре первая фиксация в курсорном цикле по читающему запросу переводит курсор в удерживаемый и вычисляет остаток, освобождая прежние блокировки. В цикле по изменяющей команде с `RETURNING` такой контроль транзакций запрещен.

[Оглавление](README.md) · [Правила урока](../../../reference/module-13.md#урок-06) · [Документация](91-further-reading.md#sources)
