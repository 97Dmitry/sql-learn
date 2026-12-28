# Действие на стороне родителя

## Syntax and Forms

После ссылки независимо укажи `ON DELETE` и `ON UPDATE`. По умолчанию — `NO ACTION`. При изменении ключа `CASCADE` переносит новый ключ, при удалении удаляет подчиненные строки. `SET NULL` обнуляет ссылку, `SET DEFAULT` присваивает умолчание. Результат обязан удовлетворять всем остальным ограничениям и ссылкам; ключ-заглушка обязан существовать, если применима проверка.

## Core Examples

У одной корзины позиции обычно являются составными частями. У финансового документа может быть обязанность сохранять историю даже после удаления адреса. Для него допустим снимок значений на момент события или запрещенное физическое удаление. Решение опирается на жизненный цикл, а не размер таблиц.

<!-- check:read -->
```sql
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid='academy.orders'::regclass AND contype='f'
ORDER BY conname;
```

```text
orders_discount_id_fkey │ FOREIGN KEY (discount_id) REFERENCES discounts(discount_id)
orders_shipping_address_id_fkey │ FOREIGN KEY (shipping_address_id) REFERENCES addresses(address_id)
orders_user_id_fkey │ FOREIGN KEY (user_id) REFERENCES users(user_id)
```

## Advanced Notes

В PostgreSQL `ON DELETE SET NULL (dest)` может очистить только адрес в составной ссылке, сохранив обязательный `shop`. Это совместимо с `MATCH SIMPLE`; при `MATCH FULL` частично пустой результат недопустим. У `ON UPDATE` такого списка нет. У `RESTRICT` на изменение ключа есть и тонкость сравнения: можно запретить замену на различимое представление, равное старому по правилам сравнения.

## Hidden Pitfalls

Сервер обеспечивает уникальность цели индексом. Индекс на ссылающихся столбцах автоматически не создается. Поиск детей при удалении или смене ключа может сканировать всю зависимую таблицу. Проверь частоту изменений, число детей, уже имеющиеся индексы с подходящим началом и цену поддержки еще одного индекса.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-03) · [Документация](91-further-reading.md#sources)
