# 02. Типы данных и выражения

[К карточкам](README.md) · [Модуль](../module-02/README.md)

## Урок 01

- [Тип выражения](../module-02/lesson-01-type-resolution/lecture/01-inference.md) — `pg_typeof` возвращает SQL-тип. Пока контекст не определил тип строкового литерала, его тип — `unknown`.
- [Приведение типов](../module-02/lesson-01-type-resolution/lecture/02-cast-context.md) — явное приведение, присваивание и неявное преобразование в выражении допускают разные переходы между типами.
- [Проверка текста](../module-02/lesson-01-type-resolution/lecture/03-validation.md) — `pg_input_is_valid(текст, имя_типа)` при неверном вводе возвращает `false`, если тип поддерживает мягкие ошибки. Иначе возможна ошибка запроса.

## Урок 02

- [Деление целых](../module-02/lesson-02-numeric/lecture/01-integers.md) — дробная часть отбрасывается в сторону нуля. Приведение результата к `numeric` её не восстановит.
- [Остаток от деления](../module-02/lesson-02-numeric/lecture/01-integers.md#знак-остатка-от-деления) — знак ненулевого `mod(a,b)` совпадает со знаком `a`. Имена `int` и `integer` равнозначны.
- [Округление](../module-02/lesson-02-numeric/lecture/02-decimals.md) — `numeric(p,s)` сначала округляет до масштаба `s`, затем проверяет, помещается ли число в тип. У `numeric` без параметров масштаб не фиксирован.
- [Тип результата `sqrt`](../module-02/lesson-02-numeric/lecture/02-decimals.md#как-тип-аргумента-влияет-на-результат-функции) — `sqrt(2)` возвращает `double precision`, `sqrt(2::numeric)` — `numeric`. Имена `decimal` и `numeric` равнозначны.
- [Точность `float(p)`](../module-02/lesson-02-numeric/lecture/03-approximate.md#что-задает-параметр-float) — `p` задаётся в битах. При `p` от 1 до 24 выбирается `real`, от 25 до 53 — `double precision`.
- [Приближённые значения](../module-02/lesson-02-numeric/lecture/03-approximate.md) — при сравнении конечных чисел с плавающей точкой учитывай допустимую погрешность. В PostgreSQL `NaN` равен `NaN`.

## Урок 03

- [Длина в символах](../module-02/lesson-03-text/lecture/01-storage.md) — `varchar(n)` допускает до `n` символов. `char(n)` дополняется пробелами справа. При сравнении двух `char` конечные пробелы не учитываются.
- [Подстрока и обрезка](../module-02/lesson-03-text/lecture/01-storage.md#выбор-подстроки-и-удаление-символов-по-краям) — `substr` нумерует символы с 1. `trim` удаляет с краёв символы из указанного набора.
- [Нормализация Unicode](../module-02/lesson-03-text/lecture/02-collation.md) — в UTF-8 `normalize(s, NFC)` приводит канонически эквивалентные строки к общей форме. Правило сортировки задаётся отдельно.
- [Начало слова](../module-02/lesson-03-text/lecture/02-collation.md#граница-слова-при-смене-регистра) — для `initcap` слова разделяет любой символ, кроме букв и цифр.
- [Границы совпадения](../module-02/lesson-03-text/lecture/03-patterns.md) — `LIKE` и `SIMILAR TO` сопоставляют шаблон со всей строкой. Оператор `~` ищет фрагмент, если шаблон не закреплён якорями.
- [Ограничение длины](../module-02/lesson-03-text/lecture/04-formatting.md#дополнение-и-обрезка-строк) — если строка длиннее заданной длины, `lpad` и `rpad` отбрасывают символы справа.
- [Отсутствие совпадений](../module-02/lesson-03-text/lecture/03-patterns.md#позиция-совпадение-или-набор-строк) — при известных аргументах `strpos` и `regexp_count` вернут 0, `regexp_match` — `NULL`, `regexp_matches` — ни одной строки.
- [Поиск без учёта регистра](../module-02/lesson-03-text/lecture/03-patterns.md) — `regexp_like(s, p, 'i')` проверяет, соответствует ли фрагмент строки регулярному выражению.
- [Соединение строк](../module-02/lesson-03-text/lecture/04-formatting.md) — `concat_ws` пропускает `NULL` среди соединяемых значений и сохраняет пустые строки. `format('%s', NULL)` вставляет пустую строку.

## Урок 04

- [Выбор ветви](../module-02/lesson-04-conditional/lecture/01-case.md) — `CASE` возвращает результат первой подходящей ветви. Если совпадений нет и `ELSE` опущен, результат — `NULL` общего типа ветвей.
- [Замена значений](../module-02/lesson-04-conditional/lecture/02-coalesce.md) — `COALESCE` возвращает первый аргумент, отличный от `NULL`. `NULLIF(a,b)` возвращает `NULL` при истинном `a = b`, иначе — первый операнд сравнения.
- [Минимум и максимум](../module-02/lesson-04-conditional/lecture/03-extrema.md) — в PostgreSQL `LEAST` и `GREATEST` пропускают `NULL` и возвращают `NULL` только тогда, когда все аргументы равны `NULL`.

## Урок 05

- [Часовой пояс](../module-02/lesson-05-time/lecture/01-instant.md) — `timestamp AT TIME ZONE zone` даёт `timestamptz`, а `timestamptz AT TIME ZONE zone` — местное время типа `timestamp`.
- [Местные сутки](../module-02/lesson-05-time/lecture/02-boundaries.md) — переведи две последовательные местные полуночи в моменты времени. Первую включи в период, вторую исключи.
- [Момент времени](../module-02/lesson-05-time/lecture/03-arithmetic.md#дата-из-полей-текста-и-секунд) — `to_timestamp(число)` принимает секунды с начала эпохи Unix. Если в `make_timestamptz` не указать часовой пояс, используется `TimeZone`.
- [Календарная разница](../module-02/lesson-05-time/lecture/03-arithmetic.md) — `interval` хранит месяцы, дни и микросекунды отдельно. `age` вычисляет разницу в календарных единицах.
- [Начало интервала](../module-02/lesson-05-time/lecture/03-arithmetic.md#интервалы-с-заданной-точкой-отсчета) — `date_bin(шаг, t, начало)` возвращает начало интервала, содержащего `t`. Шаг должен быть положительным и не содержать месяцев или более крупных календарных единиц.
- [Текущая дата](../module-02/lesson-05-time/lecture/04-series.md#текущая-дата-в-часовом-поясе-сеанса) — `current_date` — дата начала транзакции в часовом поясе сеанса.
- [Последовательность и текущее время](../module-02/lesson-05-time/lecture/04-series.md) — `generate_series` включает конечное значение, если шаг приводит точно к нему. `now()` возвращает момент начала транзакции.

## Урок 06

- [Границы](../module-02/lesson-06-ranges/lecture/01-construction.md) — конструктор с двумя заданными границами по умолчанию использует `[)`. Для `int4range`, `int8range` и `daterange` это каноническая форма.
- [Отсутствие границы](../module-02/lesson-06-ranges/lecture/02-missing.md) — `NULL` на месте границы снимает ограничение с этой стороны. `NULL::tstzrange` — неизвестный период, `empty` — период без единой точки.
- [Смежность и пересечение](../module-02/lesson-06-ranges/lecture/03-algebra.md) — `&&` проверяет наличие общего элемента, `-|-` — смежность без пересечения, `*` возвращает само пересечение.
- [Объединение и пересечение по строкам](../module-02/lesson-06-ranges/lecture/03-algebra.md#совокупное-покрытие-и-общая-часть) — `range_agg` сохраняет разрывы, `range_intersect_agg` оставляет общую часть. Обе функции пропускают `NULL`.

## Урок 07

- [Извлечение значений](../module-02/lesson-07-json/lecture/01-representation.md) — `->` и `#>` сохраняют тип документа. `->>` и `#>>` возвращают `text`, а для отсутствующего пути и JSON `null` — SQL `NULL`.
- [Тип значения JSON](../module-02/lesson-07-json/lecture/01-representation.md#какой-тип-у-корня-документа) — `json_typeof('null'::json)` возвращает текст `null`, а `json_typeof(NULL::json)` — SQL `NULL`.
- [Поиск в `jsonb`](../module-02/lesson-07-json/lecture/02-containment.md) — `?` ищет ключ объекта или строковый элемент массива на верхнем уровне. `@>` проверяет включение с учётом структуры.
- [Замена по пути](../module-02/lesson-07-json/lecture/02-containment.md#как-собрать-новое-значение-по-пути) — `jsonb_set` по умолчанию может создать последнее поле пути, если все промежуточные поля существуют.
- [Вывод совпадений](../module-02/lesson-07-json/lecture/03-path.md) — `jsonb_path_query` возвращает по строке на совпадение, `jsonb_path_query_array` — один массив всех совпадений.
- [Проверка условия](../module-02/lesson-07-json/lecture/03-path.md#наличие-результата-и-истинность-условия) — `jsonb_path_exists` проверяет наличие результата, даже если это `false`. `jsonb_path_match` проверяет истинность предиката.

## Урок 08

- [Число элементов](../module-02/lesson-08-arrays/lecture/01-shape.md) — `cardinality` пустого массива равна 0. Для отсутствующего измерения `array_length` возвращает `NULL`.
- [Удаление элементов](../module-02/lesson-08-arrays/lecture/01-shape.md#добавление-объединение-и-удаление) — `array_remove` удаляет из одномерного массива все совпадения по правилу `IS NOT DISTINCT FROM`, в том числе `NULL`.
- [Пустой массив](../module-02/lesson-08-arrays/lecture/02-quantifiers.md) — `x = ANY(a)` ложно, `x = ALL(a)` истинно даже при `x IS NULL`. Если сам массив равен `NULL`, оба результата равны `NULL`.
- [Номера и индексы](../module-02/lesson-08-arrays/lecture/03-expansion.md) — `WITH ORDINALITY` нумерует строки с 1. `generate_subscripts` возвращает исходные индексы заданного измерения.

## Урок 09

- [Логические значения и перечисления](../module-02/lesson-09-specialized/lecture/01-finite.md) — `IS NOT FALSE` истинно для `TRUE` и `NULL`. Порядок меток `enum` задаётся при объявлении типа.
- [Версия UUID](../module-02/lesson-09-specialized/lecture/02-identity.md) — `uuid` занимает 128 бит. Время в UUID версии 7 не гарантирует порядок фиксации транзакций.
- [Узлы и сети](../module-02/lesson-09-specialized/lecture/03-networks.md) — `inet` допускает ненулевые биты узла, `cidr` требует нулевых. `<<` проверяет строгое включение сетей, `<<=` допускает равенство.
- [Нумерация битов](../module-02/lesson-09-specialized/lecture/04-binary.md) — `get_bit` считает биты с нуля. У `bytea` отсчёт идёт от младшего бита внутри каждого байта, у битовой строки — слева направо.
