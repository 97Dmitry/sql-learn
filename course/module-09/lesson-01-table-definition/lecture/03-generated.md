# Вычисляемые столбцы: STORED и VIRTUAL

В `parcel` изменение количества требует пересчёта массы. Укажи в определении столбца, когда его выполнять: `столбец тип GENERATED ALWAYS AS (выражение) [VIRTUAL | STORED]`. При `STORED` сервер вычисляет массу при записи и отводит место под результат. При `VIRTUAL` вычисление происходит при чтении. Если строку часто читают и редко меняют, сохранение дорогого вычисления может окупить дополнительные затраты при записи.

В PostgreSQL 18 по умолчанию действует `VIRTUAL`. В более ранних версиях с поддержкой вычисляемых столбцов был доступен только `STORED`, и его требовалось указывать явно.

Выражение может обращаться к обычным столбцам той же строки. Подзапросы и ссылки на другие вычисляемые столбцы запрещены. Операции должны быть неизменяемыми: при одних и тех же аргументах результат всегда один. Для `VIRTUAL` дополнительно исключены пользовательские типы и функции, в том числе скрытые за операторами и приведениями.

Например, возраст на сегодня меняется и без обновления строки, поэтому `CURRENT_DATE` в выражении генерации недопустим. В отчёте рассчитывай возраст на заданную дату. Если понадобится подтвердить возраст на дату события, сохрани дату расчёта и исходные сведения. Данные из других таблиц получай запросом или пересмотри состав строки.

## Как проверить определение столбца

В `information_schema.columns` признаки `is_identity`, `is_generated` и выражение `column_default` описывают разные свойства. Сравни `product_id` и `status`.

<!-- check:read -->
```sql
SELECT column_name, data_type, is_nullable, is_identity, is_generated,
       column_default IS NOT NULL AS has_default
FROM information_schema.columns
WHERE table_schema='academy' AND table_name='products'
  AND column_name IN ('product_id','price','rating','status')
ORDER BY ordinal_position;
```

```text
product_id │ bigint │ NO │ YES │ NEVER │ f
price │ numeric │ NO │ NO │ NEVER │ f
rating │ numeric │ YES │ NO │ NEVER │ f
status │ text │ NO │ NO │ NEVER │ t
```

У `product_id` в `is_identity` стоит `YES`, хотя `has_default` ложно: нумерацию задаёт `IDENTITY`. У `status` есть обычное значение по умолчанию. Из четырёх столбцов только `rating` допускает `NULL`. Значение `NEVER` в `is_generated` означает, что ни у одного из них нет формулы.

Повтори запрос для `sandbox.parcel` перед откатом опыта. Замени схему, имя таблицы и список столбцов. Сравни `parcel_id` и `total_g`: `identity_generation` покажет режим нумерации, а `generation_expression` — формулу. Для проверки точности и масштаба чисел добавь `numeric_precision` и `numeric_scale`.

[Оглавление](README.md) · [Правила урока](../../../reference/module-09.md#урок-01) · [Документация](91-further-reading.md#источники)
