# 02. Типы данных и выражения

[К карточкам](README.md) · [Модуль](../module-02/README.md)

## Урок 01

- [Литерал, столбец и выбор оператора](../module-02/lesson-01-type-resolution/lecture/01-inference.md) — `pg_typeof` возвращает тип выражения; голый строковый литерал до разрешения контекста имеет тип `unknown`.
- [Контекст приведения, typmod и точка потери](../module-02/lesson-01-type-resolution/lecture/02-cast-context.md) — Явное преобразование, присваивание и неявный переход в выражении допускают разные множества путей.
- [Контролируемый разбор грязных строк](../module-02/lesson-01-type-resolution/lecture/03-validation.md) — `pg_input_is_valid(текст, имя_типа)` проверяет ввод для поддерживающих мягкие ошибки типов; это не общий перехват исключений.

## Урок 02

- [Остаток](../module-02/lesson-02-numeric/lecture/01-integers.md#что-осталось-после-деления) — ненулевой `mod(a,b)` имеет знак `a`; `int` равнозначен `integer`.
- [Выбор точности](../module-02/lesson-02-numeric/lecture/03-approximate.md#что-задает-параметр-float) — `float(1..24)` → `real`, `float(25..53)` → `double precision`; параметр задан в битах.
- [Тип вычисления](../module-02/lesson-02-numeric/lecture/02-decimals.md#точность-входа-и-точность-функции) — `decimal` = `numeric`; `sqrt(2)` → `double precision`, `sqrt(2::numeric)` → `numeric`.

- [Целая арифметика и переполнение](../module-02/lesson-02-numeric/lecture/01-integers.md) — Деление двух целых отбрасывает дробную часть к нулю; позднее приведение не восстанавливает потерю.
- [Десятичные деньги, масштаб и единица расчета](../module-02/lesson-02-numeric/lecture/02-decimals.md) — `numeric(p,s)` сначала округляет до масштаба `s`, затем проверяет вместимость; у `numeric` без параметров масштаб не фиксирован.
- [Приближенные числа, допуски и особые значения](../module-02/lesson-02-numeric/lecture/03-approximate.md) — Для конечных приближенных измерений граница ошибки должна быть частью спецификации; `NaN` в PostgreSQL равен `NaN`.

## Урок 03

- [Срез](../module-02/lesson-03-text/lecture/01-storage.md#границы-среза-и-набор-удаляемых-символов) — `substr` считает позиции от 1, `trim` удаляет с краев символы заданного набора.
- [Регистр](../module-02/lesson-03-text/lecture/02-collation.md#граница-слова-при-смене-регистра) — у `initcap` граница слова проходит по символам, которые не являются буквами или цифрами.
- [Если совпадений нет](../module-02/lesson-03-text/lecture/03-patterns.md#позиция-совпадение-или-набор-строк) — для известной строки `strpos` и `regexp_count` → 0, `regexp_match` → `NULL`, `regexp_matches` → 0 строк.
- [Длина подписи](../module-02/lesson-03-text/lecture/04-formatting.md#когда-преобразование-теряет-данные) — `lpad` и `rpad` обрезают лишнее **справа**.

- [Регулярные выражения](../module-02/lesson-03-text/lecture/03-patterns.md) — `regexp_like(s, p, 'i')` проверяет совпадение без учета регистра.

- [Символы, байты и дополнение пробелами](../module-02/lesson-03-text/lecture/01-storage.md) — `varchar(n)` ограничен числом символов; `char(n)` дополняется пробелами, которые при сравнении двух `char` несущественны.
- [Нормализация Unicode, регистр и равенство](../module-02/lesson-03-text/lecture/02-collation.md) — В UTF-8 `normalize(s, NFC)` приводит канонически эквивалентные последовательности к общей форме; collation выбирается отдельно.
- [Четыре режима сопоставления](../module-02/lesson-03-text/lecture/03-patterns.md) — `LIKE` и `SIMILAR TO` проверяют всю строку; POSIX `~` ищет фрагмент, пока границы не зафиксированы якорями.
- [Сборка подписи и извлечение полей](../module-02/lesson-03-text/lecture/04-formatting.md) — `concat_ws` пропускает аргументы `NULL`, но оставляет пустые строки; `format('%s', NULL)` вставляет пустой текст.

## Урок 04

- [Ветвление CASE и общий тип результата](../module-02/lesson-04-conditional/lecture/01-case.md) — У `CASE` выбирается первая истинная ветвь; без срабатывания и без `ELSE` возвращается типизированный `NULL`.
- [Подстановка COALESCE и снятие маркера NULLIF](../module-02/lesson-04-conditional/lecture/02-coalesce.md) — `COALESCE` выбирает первый известный аргумент; `NULLIF(a,b)` дает `NULL` при истинном равенстве, иначе возвращает первый операнд сравнения.
- [Экстремумы и полнота одной строки](../module-02/lesson-04-conditional/lecture/03-extrema.md) — В PostgreSQL `GREATEST` и `LEAST` игнорируют `NULL`, пока есть хотя бы один известный аргумент.

## Урок 05

- [Сборка момента](../module-02/lesson-05-time/lecture/03-arithmetic.md#дата-из-полей-текста-и-секунд) — `to_timestamp(число)` принимает секунды Unix; `make_timestamptz` без явной зоны использует `TimeZone`.
- [Календарная дата](../module-02/lesson-05-time/lecture/04-series.md#чьи-сегодня-сутки) — `current_date` соответствует началу транзакции в зоне сеанса.

- [Сетка времени](../module-02/lesson-05-time/lecture/03-arithmetic.md#интервалы-с-заданной-точкой-отсчета) — `date_bin(шаг, t, начало)` дает начало интервала, шаг положительный и без месяцев.

- [Шкала времени и AT TIME ZONE](../module-02/lesson-05-time/lecture/01-instant.md) — `timestamp AT TIME ZONE zone` дает момент; `timestamptz AT TIME ZONE zone` дает показание местных часов без зоны.
- [Местные сутки и перевод часов](../module-02/lesson-05-time/lecture/02-boundaries.md) — Для местного дня переводи в моменты две соседние календарные полуночи; правая граница исключается.
- [Интервалы, усечение и возраст](../module-02/lesson-05-time/lecture/03-arithmetic.md) — В `interval` месяцы, дни и микросекунды хранятся раздельно; `age` дает календарную разницу.
- [Шкала наблюдений и источник «сейчас»](../module-02/lesson-05-time/lecture/04-series.md) — `generate_series` включает достижимый конец; `now()` фиксируется в начале транзакции.

## Урок 06

- [Агрегаты диапазонов](../module-02/lesson-06-ranges/lecture/03-algebra.md#совокупное-покрытие-и-общая-часть) — `range_agg` сохраняет разрывы покрытия, `range_intersect_agg` вычисляет общую часть.

- [Подтип, границы и канонизация](../module-02/lesson-06-ranges/lecture/01-construction.md) — Конструктор из двух концов по умолчанию создает `[)`; у дискретных встроенных диапазонов есть каноническая форма.
- [Пустота, неизвестность и бесконечность](../module-02/lesson-06-ranges/lecture/02-missing.md) — Пропущенный аргумент-значение `NULL` на месте конца снимает ограничение; `NULL::tstzrange` означает отсутствие всего диапазона.
- [Принадлежность, смежность и multirange](../module-02/lesson-06-ranges/lecture/03-algebra.md) — `&&` проверяет общий элемент, `-|-` — смежность без пересечения; `*` вычисляет пересечение.

## Урок 07

- [Вид значения](../module-02/lesson-07-json/lecture/01-representation.md#какой-тип-у-корня-документа) — `json_typeof('null')` → текст `null`, `json_typeof(NULL)` → SQL `NULL`.
- [Создание по пути](../module-02/lesson-07-json/lecture/02-containment.md#как-собрать-новое-значение-по-пути) — `jsonb_set` не создает цепочку отсутствующих предков.
- [Проверка пути](../module-02/lesson-07-json/lecture/03-path.md#разворачивание-объекта-и-проверка-условия) — `jsonb_path_exists` проверяет наличие элемента, `jsonb_path_match` — результат предиката.

- [Представление и извлечение](../module-02/lesson-07-json/lecture/01-representation.md) — `->` и `#>` сохраняют JSON-тип; `->>` и `#>>` возвращают `text` и скрывают различие между отсутствующим путем и JSON `null`.
- [Включение, ключи и сборка объекта](../module-02/lesson-07-json/lecture/02-containment.md) — `?` ищет ключ объекта или строковый элемент на верхнем уровне; `@>` проверяет структурное включение.
- [Пути, последовательности и число строк](../module-02/lesson-07-json/lecture/03-path.md) — `jsonb_path_query` возвращает набор; `jsonb_path_query_array` упаковывает ту же последовательность в один массив.

## Урок 08

- [Изменение формы](../module-02/lesson-08-arrays/lecture/01-shape.md#добавление-объединение-и-удаление) — `array_remove` удаляет все совпадения, в том числе по `IS NOT DISTINCT FROM NULL` для аргумента `NULL`.

- [Форма, границы и срез](../module-02/lesson-08-arrays/lecture/01-shape.md) — `cardinality` пустого массива равна нулю; `array_length` по отсутствующему измерению дает `NULL`.
- [Кванторы и включение](../module-02/lesson-08-arrays/lecture/02-quantifiers.md) — Для пустого массива `x = ANY(a)` ложно, `x = ALL(a)` истинно даже при `x IS NULL`; неизвестный массив дает неизвестность.
- [Раскрытие без потери индекса](../module-02/lesson-08-arrays/lecture/03-expansion.md) — `WITH ORDINALITY` считает строки с 1; `generate_subscripts` выдает действительные индексы измерения.

## Урок 09

- [Булево решение и перечисление состояний](../module-02/lesson-09-specialized/lecture/01-finite.md) — `IS NOT FALSE` принимает и `TRUE`, и `NULL`; порядок `enum` задается объявлением меток.
- [Идентификатор UUID и версия формата](../module-02/lesson-09-specialized/lecture/02-identity.md) — `uuid` хранит 128 бит; версия 7 содержит время, но не гарантирует порядок фиксации транзакций.
- [Узлы, подсети и длина префикса](../module-02/lesson-09-specialized/lecture/03-networks.md) — `inet` допускает ненулевые биты узла, `cidr` описывает сеть; `<<` требует строгого вложения, `<<=` допускает равенство.
- [Байты, биты и порядок нумерации](../module-02/lesson-09-specialized/lecture/04-binary.md) — `get_bit` у `bytea` нумерует внутри байта от младшего бита; у `bit` — от левого края.
