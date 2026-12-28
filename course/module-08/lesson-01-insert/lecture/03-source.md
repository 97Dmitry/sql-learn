# Поток строк и владение номером

## Logical Model

`INSERT … SELECT` переносит все строки результата, включая повторы. Начни с просмотра проекции и проверки уникальности ее ключа. Пустой поток вставляет ноль строк. Псевдонимы не связывают исходные поля с целевыми по имени.

## Core Examples

<!-- check:read -->
```sql
SELECT 'sku:' || sku AS code, 2 AS qty
FROM products WHERE product_id IN (1,2) ORDER BY 1;
```

```text
sku:LAP-100 │ 2
sku:LAP-110 │ 2
```

```sql
INSERT INTO sandbox.arrivals (code, qty)
SELECT 'sku:' || sku, 2 FROM academy.products WHERE product_id IN (1,2);
SELECT code, qty, note FROM sandbox.arrivals WHERE code LIKE 'sku:%' ORDER BY code;
ROLLBACK;
```

## Advanced Notes

Identity — генерация через связанную последовательность. Она подразумевает `NOT NULL`, уникальность обеспечивает здесь первичный ключ. В режиме `ALWAYS` для обычного `INSERT` чужой явный номер требует `OVERRIDING SYSTEM VALUE` после списка полей. `BY DEFAULT` принимает его без такого указания. `OVERRIDING USER VALUE` полезно при копировании: даже переданные номера заменяются новыми. `COPY FROM` имеет отдельное правило (08.06).

## Hidden Pitfalls

На чистой таблице явно вставленный `id=1` может конфликтовать со следующей автоматической вставкой. Пропуски возможны даже у последовательности без ручных номеров: вычисление произошло раньше ошибки. Порядок выделения номеров не задает порядок фиксации транзакций. Не строй на нем юридически непрерывную нумерацию.

[Оглавление](README.md) · [Правила урока](../../../reference/module-08.md#урок-01) · [Документация](91-further-reading.md#sources)
