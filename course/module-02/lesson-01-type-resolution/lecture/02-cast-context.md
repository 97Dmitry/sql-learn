# Контекст приведения, typmod и точка потери

## Definitions

В `pg_cast.castcontext` код `i` разрешает неявное применение в выражениях, `a` добавляет возможность присваивания к явному вызову, `e` оставляет только явное. У записи в колонку свой целевой тип. Равного права сравнить произвольные две колонки из этого не следует.

## Syntax and Forms

Модификатор типа (`typmod`) — параметр вроде `(5,2)` или `(3)` у `numeric(5,2)` и `varchar(3)`. Он ограничивает результат применения типа; это не отдельный базовый тип для каждого возможного размера.

## Core Examples

<!-- check:read -->
```sql
SELECT CAST('00042' AS integer) AS n, CAST('00042' AS varchar(3)) AS short,
       pg_typeof(1.237::numeric(5,2)) AS base_type, 1.237::numeric(5,2) AS value;
```

```text
42 │ 000 │ numeric │ 1.24
```

В первом поле утеряна исходная ширина, во втором — значащий хвост, в четвертом произошло округление. `pg_typeof` показывает базовый `numeric`, узнать исходную декларацию по результату сложения нельзя. Явное сужение `varchar` обрезает лишние символы; при записи слишком длинной строки без такого явного сужения обычно будет ошибка, с исключением для лишних пробелов.

## Advanced Notes

Не все переходы описаны строками `pg_cast`: например, существуют общие механизмы преобразования через ввод/вывод текста. Нельзя делать вывод о возможности произвольного `CAST` только по отсутствию пары в каталоге. Для диагностики самого типа колонки посмотри `data_type`, `character_maximum_length`, `numeric_precision`, `numeric_scale` в `information_schema.columns`, ограничив `table_schema`, `table_name`, `column_name`.

<!-- check:read -->
```sql
SELECT column_name, data_type, numeric_precision, numeric_scale
FROM information_schema.columns
WHERE table_schema = 'academy' AND table_name = 'products'
  AND column_name IN ('price', 'product_id')
ORDER BY column_name;
```

```text
price │ numeric │ 10 │ 2
product_id │ bigint │ 64 │ 0
```

## Hidden Pitfalls

Преобразование `product_id::text` меняет равенство с ключом `'007'`, сортировку и выражение, для которого может пригодиться индекс. Сначала реши, является ли внешнее значение кодом или записью числа. Для параметра неизвестного типа надежнее зафиксировать требуемый тип на входе; данные не нужно подгонять под случайный клиентский тип.

[Оглавление](README.md) · [Правила урока](../../../reference/module-02.md#урок-01) · [Документация](91-further-reading.md#sources)
