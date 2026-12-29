# Справочный указатель курса

Указатель по конструкциям и понятиям SQL/PostgreSQL: где в курсе разобрана каждая тема.

Лекции разбиты по темам, поэтому ссылка ведет прямо в нужный файл, а часто и в конкретный раздел. Это позволяет использовать курс как справочник, не перечитывая урок целиком.

- Нужно не «где прочитать», а «как это работает» одной таблицей — [справочные карточки](reference/README.md).
- Читать урок целиком: `course/module-0N/lesson-XX-<slug>/lecture/README.md`
- Вернуться к работе: раздел «Прогресс» в тренажёре.
- Для старта: [первый запрос](module-01/lesson-01-select-core/lecture/01-query-skeleton.md#первый-запуск) и [идентификаторы, литералы, `42703`, `42P01`, `42601`](module-01/lesson-01-select-core/lecture/01-query-skeleton.md#имена-и-литералы).
- Ищи по названию SQL-конструкции или по-русски. После ссылок в модулях 02–15 указаны также поисковые термины и названия смежных понятий.

## Условные обозначения
- **разобрано** — тема раскрыта как основная.
- *упомянуто* — тема введена на уровне корректной ориентации, полный разбор позже.

---

## Формирование результата

| Тема | Статус | Где |
| --- | --- | --- |
| `SELECT` как слой конструирования результата | разобрано | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md) |
| Подпись: `concat_ws`, вывод даты при `DateStyle`, разделители | введено | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md#формат-подписи-и-части-строки) |
| Выражения в `SELECT`, арифметика, конкатенация | разобрано | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md#в-select-можно-и-нужно-делать-больше) |
| `CASE` (searched и simple), производные признаки | разобрано | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md#условные-значения-case) |
| `CASE`: порядок веток, неявный `ELSE NULL`, `NULL` в simple `CASE` | разобрано | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md#logical-model) |
| `NULL` в вычисляемых выражениях, строгость `||` и арифметики, `concat()` vs `||` | разобрано | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md#null-в-вычисляемых-выражениях) |
| Alias и правила видимости | разобрано | [01.01](module-01/lesson-01-select-core/lecture/03-select-expressions.md#advanced-note-видимость-псевдонимов) |
| Контракт результата: поля, кардинальность, порядок | разобрано | [01.01](module-01/lesson-01-select-core/lecture/05-result-contract.md) |
| Канонический каркас запроса | разобрано | [01.01](module-01/lesson-01-select-core/lecture/01-query-skeleton.md) |
| Логическая модель обработки запроса | разобрано | [01.01](module-01/lesson-01-select-core/lecture/02-logical-model.md) · [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/01-duplicates-and-projection.md#logical-model) |

## Фильтрация

| Тема | Статус | Где |
| --- | --- | --- |
| `WHERE` и трехзначная логика, `IS UNKNOWN`, `IS NOT TRUE` | разобрано | [01.02](module-01/lesson-02-where-null/lecture/01-where-and-null.md) |
| `NULL`, `IS NULL`, `IS NOT NULL` | разобрано | [01.02](module-01/lesson-02-where-null/lecture/01-where-and-null.md#пример-с-null) |
| `NULL` при удалении дубликатов | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#distinct-и-null) |
| Булевы поля в условиях | разобрано | [01.02](module-01/lesson-02-where-null/lecture/01-where-and-null.md#булевы-поля) |
| `AND`, `OR`, `NOT` и приоритет операторов | разобрано | [01.02](module-01/lesson-02-where-null/lecture/02-compound.md#составные-условия-and-or-not) |
| Скобки вокруг `OR`-группы в составном предикате | разобрано | [01.02](module-01/lesson-02-where-null/lecture/02-compound.md#практическое-правило-скобки-вокруг-or-группы) |
| Таблицы истинности `AND` / `OR` с `UNKNOWN` | разобрано | [01.02](module-01/lesson-02-where-null/lecture/02-compound.md#трехзначная-логика-в-составных-условиях) |
| `NOT` над `UNKNOWN`; `<>` не включает `NULL` | разобрано | [01.02](module-01/lesson-02-where-null/lecture/02-compound.md#not-и-null) |
| `LIKE`, `ILIKE`, чувствительность к регистру | разобрано | [01.03](module-01/lesson-03-text-patterns/lecture/01-matching.md) |
| Экранирование `%` и `_`, символ по умолчанию, клауза `ESCAPE` | разобрано | [01.03](module-01/lesson-03-text-patterns/lecture/02-escape.md#экранирование--и-_) |
| `BETWEEN` и включение границ | разобрано | [01.04](module-01/lesson-04-ranges/lecture/01-bounds.md) |
| Порядок границ `BETWEEN`, пустой результат при перестановке, `BETWEEN SYMMETRIC` | разобрано | [01.04](module-01/lesson-04-ranges/lecture/01-bounds.md#перевернутые-границы-between-их-не-сортирует) |
| `NOT BETWEEN` и его поведение при `NULL` | разобрано | [01.04](module-01/lesson-04-ranges/lecture/01-bounds.md#not-between-и-null) |
| `NULL` в границе, `FALSE AND UNKNOWN` | разобрано | [01.04](module-01/lesson-04-ranges/lecture/01-bounds.md#not-between-и-null) |
| `LIKE` и недетерминированная collation в PostgreSQL 18 | упомянуто | [01.03](module-01/lesson-03-text-patterns/lecture/02-escape.md#advanced-notes) |
| `FETCH NEXT`, порядок отбора и порядок показа при ничьей | разобрано | [01.06](module-01/lesson-06-pagination/lecture/02-with-ties.md#практическое-правило) |
| Полуинтервалы для `timestamp` | разобрано | [01.04](module-01/lesson-04-ranges/lecture/02-periods.md#где-лучше-писать-явные-границы) |
| Пересечение периодов, касание, пустой полуинтервал и срок без ограничения | разобрано | [01.04](module-01/lesson-04-ranges/lecture/02-periods.md#когда-два-периода-пересекаются) |
| Граница из `date` по `timestamptz` зависит от часового пояса сессии | разобрано | [01.04](module-01/lesson-04-ranges/lecture/02-periods.md#оговорка-граница-из-date-зависит-от-часового-пояса-сессии) |

## Сортировка и ограничение результата

| Тема | Статус | Где |
| --- | --- | --- |
| `ORDER BY`, многоключевая сортировка | разобрано | [01.05](module-01/lesson-05-ordering/lecture/01-order-by.md) |
| Имя результата или входной столбец, порядковый номер и `COLLATE "C"` | разобрано | [01.05](module-01/lesson-05-ordering/lecture/02-sort-expressions.md) |
| Неполная страница, продолжение по ключу, сдвиг `OFFSET` при изменении данных | разобрано | [01.06](module-01/lesson-06-pagination/lecture/03-pages.md) |
| Порядок значений внутри типа при сортировке (`FALSE < TRUE`, даты, collation текста) | разобрано | [01.05](module-01/lesson-05-ordering/lecture/01-order-by.md#порядок-значений-внутри-типа) |
| `NULLS FIRST` / `NULLS LAST` | разобрано | [01.05](module-01/lesson-05-ordering/lecture/01-order-by.md#куда-попадает-null-при-сортировке) |
| Умолчания размещения `NULL`: `ASC` = `NULLS LAST`, `DESC` = `NULLS FIRST` | разобрано | [01.05](module-01/lesson-05-ordering/lecture/01-order-by.md#куда-попадает-null-при-сортировке) |
| Детерминизм и tie-breaker | разобрано | [01.06](module-01/lesson-06-pagination/lecture/02-with-ties.md#детерминированный-top-n) |
| `FETCH FIRST ... WITH TIES` | разобрано | [01.06](module-01/lesson-06-pagination/lecture/02-with-ties.md#advanced-note-tie-breaker-уничтожает-with-ties) |
| Как дополнительный ключ меняет группу `WITH TIES` | разобрано | [01.06](module-01/lesson-06-pagination/lecture/02-with-ties.md#advanced-note-tie-breaker-уничтожает-with-ties) |
| `LIMIT`, `OFFSET`, `FETCH FIRST ... ROWS ONLY` | разобрано | [01.06](module-01/lesson-06-pagination/lecture/01-limit-fetch.md) |

## Дубликаты

| Тема | Статус | Где |
| --- | --- | --- |
| Что считается дубликатом результата | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/01-duplicates-and-projection.md#definitions) |
| Ключ дедупликации = весь `SELECT`-список | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/01-duplicates-and-projection.md#ключ-дедупликации-весь-select-список) |
| Повтор той же колонки в `SELECT DISTINCT` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/01-duplicates-and-projection.md#повтор-той-же-колонки-ключ-не-расширяет) |
| Репрезентативная строка на группу | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/01-duplicates-and-projection.md#репрезентативная-строка) |
| `DISTINCT`: синтаксис и whole-row semantics | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md) |
| `SELECT ALL` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#syntax-and-forms) |
| `DISTINCT` на выражениях | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#distinct-на-выражениях) |
| Ограничение `ORDER BY` для plain `DISTINCT` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#order-by-при-plain-distinct) |
| `DISTINCT` не гарантирует порядок вывода | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#distinct-не-сортирует) |
| `DISTINCT` вместе с `LIMIT`; когда tie-breaker не нужен | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#distinct-и-limit) |
| Дедупликация сравнивает по равенству типа (`25.50` = `25.5`) | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#сравнение-идет-по-равенству-типа-а-не-по-внешнему-виду) |
| `DISTINCT` — модификатор строки, а не функция | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md#distinct-не-является-функцией) |
| `DISTINCT ON` (PostgreSQL-specific) | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md) |
| Модель выполнения `DISTINCT ON` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#logical-model) |
| Правило левого префикса `ORDER BY` для `DISTINCT ON` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#правило-левого-префикса-order-by) |
| Направление сортировки в левом префиксе `DISTINCT ON` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#правило-про-выражения-а-не-про-направление) |
| Независимая сортировка результата `DISTINCT ON` во внешнем запросе | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#следствие-итоговая-сортировка-не-свободна) |
| Tie-breaker и детерминизм в `DISTINCT ON` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#tie-breaker-и-детерминизм) |
| `NULL` в `ORDER BY` при `DISTINCT ON` определяет выжившую строку | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#null-в-order-by-определяет-состав-ответа) |
| `NULL`-значения ключа `DISTINCT ON` как одна группа | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md#связь-с-дедупликацией) |
| Ключ `DISTINCT ON` вне `SELECT`-списка и в виде выражения | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#advanced-notes) |
| `DISTINCT ON` без `ORDER BY` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#distinct-on-без-order-by) |
| `DISTINCT ON` против `LIMIT 1` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#почему-не-limit-1) |
| `IS DISTINCT FROM` / `IS NOT DISTINCT FROM` | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md) |
| Отрицание, сохраняющее `NULL`-группу | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md#отрицание-которое-сохраняет-null-группу) |
| `NOT IN` со скрытым `NULL` в списке | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md#not-in-со-скрытым-null) |
| Выбор между `DISTINCT`, `DISTINCT ON` и группировкой | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/05-when-not-to-use.md#выбор-конструкции) |

## Инженерная дисциплина

| Тема | Статус | Где |
| --- | --- | --- |
| Самодостаточность SQL-файла, `search_path` | разобрано | [01.01](module-01/lesson-01-select-core/lecture/04-sql-file-discipline.md) |
| Скрытые ловушки и антипаттерны выборки | разобрано | [01.01](module-01/lesson-01-select-core/lecture/06-pitfalls.md) |
| Антипаттерны дедупликации | разобрано | [01.07](module-01/lesson-07-distinct-and-duplicates/lecture/05-when-not-to-use.md#counterexamples-and-anti-patterns) |

## 02. Типы данных и выражения

- [02.01 · Литерал, столбец и выбор оператора](module-02/lesson-01-type-resolution/lecture/01-inference.md) — `unknown`, `pg_typeof`, `CAST`, `::`
- [02.01 · Контекст приведения, typmod и точка потери](module-02/lesson-01-type-resolution/lecture/02-cast-context.md) — `pg_cast`, `typmod`, `information_schema.columns`
- [02.01 · Контролируемый разбор грязных строк](module-02/lesson-01-type-resolution/lecture/03-validation.md) — `pg_input_error_info`, `pg_input_is_valid`, `SQLSTATE`
- [02.02 · Целая арифметика и переполнение](module-02/lesson-02-numeric/lecture/01-integers.md) — `integer`, `int`, `bigint`, `div`, `mod`, `%`, `trunc`
- [02.02 · Десятичные деньги, масштаб и единица расчета](module-02/lesson-02-numeric/lecture/02-decimals.md) — `numeric`, `decimal`, `round`, `sign`, `sqrt`, `power`
- [02.02 · Приближенные числа, допуски и особые значения](module-02/lesson-02-numeric/lecture/03-approximate.md) — `float(p)`, `real`, `double precision`, `NaN`, `Infinity`
- [02.03 · Символы, байты и дополнение пробелами](module-02/lesson-03-text/lecture/01-storage.md) — `char`, `varchar`, `text`, `length`, `octet_length`, `bit_length`, `trim`, `substr`
- [02.03 · Нормализация Unicode, регистр и равенство](module-02/lesson-03-text/lecture/02-collation.md) — `COLLATE`, `normalize`, `NFC`, `initcap`
- [02.03 · Четыре режима сопоставления](module-02/lesson-03-text/lecture/03-patterns.md) — `LIKE`, `ILIKE`, `SIMILAR TO`, `strpos`, `regexp_like`, `regexp_match`, `regexp_matches`, `regexp_count`, `regexp_split_to_table`
- [02.03 · Сборка подписи и извлечение полей](module-02/lesson-03-text/lecture/04-formatting.md) — `concat`, `concat_ws`, `format`, `split_part`, `string_to_array`, `string_to_table`, `lpad`, `rpad`, `reverse`, `translate`
- [02.04 · Ветвление CASE и общий тип результата](module-02/lesson-04-conditional/lecture/01-case.md) — `CASE WHEN`, `ELSE`
- [02.04 · Подстановка COALESCE и снятие маркера NULLIF](module-02/lesson-04-conditional/lecture/02-coalesce.md) — `COALESCE`, `NULLIF`
- [02.04 · Экстремумы и полнота одной строки](module-02/lesson-04-conditional/lecture/03-extrema.md) — `LEAST`, `GREATEST`
- [02.05 · Шкала времени и AT TIME ZONE](module-02/lesson-05-time/lecture/01-instant.md) — `timestamp`, `timestamptz`, `AT TIME ZONE`
- [02.05 · Местные сутки и перевод часов](module-02/lesson-05-time/lecture/02-boundaries.md) — `DST`, `TimeZone`
- [02.05 · Интервалы, усечение и возраст](module-02/lesson-05-time/lecture/03-arithmetic.md) — `interval`, `age`, `date_trunc`, `date_bin`, `make_date`, `make_interval`, `make_timestamp`, `make_timestamptz`, `date_part`, `to_date`, `to_timestamp`
- [02.05 · Шкала наблюдений и источник «сейчас»](module-02/lesson-05-time/lecture/04-series.md) — `generate_series`, `now`, `current_date`, `current_timestamp`, `clock_timestamp`
- [02.06 · Подтип, границы и канонизация](module-02/lesson-06-ranges/lecture/01-construction.md) — `daterange`, `tstzrange`, `int4range`
- [02.06 · Пустота, неизвестность и бесконечность](module-02/lesson-06-ranges/lecture/02-missing.md) — `isempty`, `lower_inf`, `upper_inf`
- [02.06 · Принадлежность, смежность и multirange](module-02/lesson-06-ranges/lecture/03-algebra.md) — `@>`, `&&`, `multirange`, `range_merge`, `range_agg`, `range_intersect_agg`
- [02.07 · Представление и извлечение](module-02/lesson-07-json/lecture/01-representation.md) — `json`, `jsonb`, `->`, `->>`, `json_typeof`, `jsonb_typeof`
- [02.07 · Включение, ключи и сборка объекта](module-02/lesson-07-json/lecture/02-containment.md) — `@>`, `?`, `jsonb_build_object`, `to_json`, `to_jsonb`, `jsonb_set`
- [02.07 · Пути, последовательности и число строк](module-02/lesson-07-json/lecture/03-path.md) — `jsonb_object_keys`, `jsonb_each_text`, `JSONPath`, `jsonb_path_exists`, `jsonb_path_match`, `jsonb_path_query`, `jsonb_path_query_first`
- [02.08 · Форма, границы и срез](module-02/lesson-08-arrays/lecture/01-shape.md) — `ARRAY`, `cardinality`, `array_length`, `array_append`, `array_remove`, `array_cat`
- [02.08 · Кванторы и включение](module-02/lesson-08-arrays/lecture/02-quantifiers.md) — `ANY`, `ALL`, `@>`
- [02.08 · Раскрытие без потери индекса](module-02/lesson-08-arrays/lecture/03-expansion.md) — `unnest`, `WITH ORDINALITY`, `generate_subscripts`
- [02.09 · Булево решение и перечисление состояний](module-02/lesson-09-specialized/lecture/01-finite.md) — `boolean`, `enum`
- [02.09 · Идентификатор UUID и версия формата](module-02/lesson-09-specialized/lecture/02-identity.md) — `uuid`
- [02.09 · Узлы, подсети и длина префикса](module-02/lesson-09-specialized/lecture/03-networks.md) — `inet`, `cidr`, `masklen`
- [02.09 · Байты, биты и порядок нумерации](module-02/lesson-09-specialized/lecture/04-binary.md) — `bytea`, `bit`, `get_bit`

## 03. Соединения таблиц

- [03.01 · Декартово произведение и единица результата](module-03/lesson-01-join-model/lecture/01-cross.md) — `CROSS JOIN`
- [03.01 · Условие совпадения и последующий отбор](module-03/lesson-01-join-model/lecture/02-inner.md) — `INNER JOIN`, `ON`, `WHERE`
- [03.02 · Сохраняемая сторона и место фильтра](module-03/lesson-02-outer-joins/lecture/01-preservation.md) — `LEFT JOIN`, `RIGHT JOIN`
- [03.02 · Признак отсутствия и сверка двух списков](module-03/lesson-02-outer-joins/lecture/02-absence.md) — `FULL JOIN`, `IS NULL`
- [03.03 · Сколько пар дает один ключ](module-03/lesson-03-cardinality/lecture/01-multiplicity.md) — `1:N`, `N:M`
- [03.03 · Как проверить смысл суммы](module-03/lesson-03-cardinality/lecture/02-double-count.md) — `JOIN`, `SUM`
- [03.04 · Период действия и принадлежность точки](module-03/lesson-04-temporal-join/lecture/01-intervals.md) — `JOIN`, `BETWEEN`
- [03.04 · Последняя вступившая в силу версия](module-03/lesson-04-temporal-join/lecture/02-as-of.md) — `valid_from`, `DISTINCT ON`
- [03.05 · Роли категории, родителя и предка](module-03/lesson-05-self-join/lecture/01-hierarchy.md) — `self join`, `parent_id`
- [03.05 · Симметрия и устойчивый порядок](module-03/lesson-05-self-join/lecture/02-pairs.md) — `self join`, `<`
- [03.06 · Общие имена и контракт выдачи](module-03/lesson-06-join-syntax/lecture/01-using.md) — `JOIN USING`
- [03.06 · Как схема незаметно меняет предикат](module-03/lesson-06-join-syntax/lecture/02-natural.md) — `NATURAL JOIN`
- [03.06 · Приоритет запятой и дерево соединений](module-03/lesson-06-join-syntax/lecture/03-scope.md) — `FROM`, `JOIN`, `AS`

## 04. Агрегаты и группировка

- [04.01 · Пустой вход и известные значения](module-04/lesson-01-aggregate-input/lecture/01-null-input.md) — `count`, `sum`, `avg`, `min`, `max`, `bool_and`, `every`, `bool_or`
- [04.01 · Что считает каждый счётчик](module-04/lesson-01-aggregate-input/lecture/01-null-input.md#что-считает-каждый-счётчик) — `count(*)`, `count(x)` и `count(DISTINCT x)` на одном входе.
- [04.01 · Единицы, тип результата и веса](module-04/lesson-01-aggregate-input/lecture/02-measures.md) — `numeric`, `avg`
- [04.01 · Округление строк и итога](module-04/lesson-01-aggregate-input/lecture/02-measures.md#на-каком-шаге-округлять) — `sum`, `round`, `double precision`
- [04.02 · Эквивалентность строк и вычисляемые ключи](module-04/lesson-02-group-by/lecture/01-keys.md) — `GROUP BY`
- [04.02 · Функциональная зависимость и детальность](module-04/lesson-02-group-by/lecture/02-dependencies.md) — `PRIMARY KEY`
- [04.03 · Состав наблюдений и допуск группы](module-04/lesson-03-having/lecture/01-population.md) — `WHERE`, `HAVING`
- [04.03 · Общая группа и перестановка условий](module-04/lesson-03-having/lecture/02-one-group.md) — `HAVING`, `GROUP BY ()`
- [04.04 · Объект подсчета и повторы](module-04/lesson-04-filter-distinct/lecture/01-within-distinct.md) — `count(DISTINCT)`
- [04.04 · Условный вход и нулевой вклад](module-04/lesson-04-filter-distinct/lecture/02-conditional.md) — `FILTER`, `CASE`
- [04.05 · Наборы ключей и пустая группировка](module-04/lesson-05-grouping-sets/lecture/01-levels.md) — `GROUPING SETS`, `ROLLUP`, `CUBE`
- [04.05 · Маска уровня и реальные пропуски](module-04/lesson-05-grouping-sets/lecture/02-masks.md) — `GROUPING`
- [04.06 · Порядок аргументов и разделители](module-04/lesson-06-collections/lecture/01-ordered-input.md) — `array_agg`, `string_agg`, `ORDER BY`, `json_agg`, `json_object_agg`, `jsonb_object_agg`, `jsonb_object_agg_unique`
- [04.06 · Формат документа и пустой список](module-04/lesson-06-collections/lecture/02-empty-list.md) — `jsonb_agg`, `FILTER`
- [04.06 · Покрытие по группам и разрывы](module-04/lesson-06-collections/lecture/03-coverage.md) — `range_agg`, `range_intersect_agg`, `@>`, `empty`
- [04.07 · Порядковые статистики и интерполяция](module-04/lesson-07-statistics/lecture/01-quantiles.md) — `percentile_cont`, `percentile_disc`, `mode`
- [04.07 · Разброс, ковариация и корреляция](module-04/lesson-07-statistics/lecture/02-dispersion.md) — `stddev`, `var_pop`, `var_samp`, `corr`, `covar_pop`, `covar_samp`, `regr_count`

## 05. Подзапросы и операции над множествами

- [05.01 · Скалярный контекст и число строк](module-05/lesson-01-scalar-subqueries/lecture/01-contract.md) — `SELECT`, `21000`
- [05.01 · Ссылка наружу и доказательство единственности](module-05/lesson-01-scalar-subqueries/lecture/02-correlation.md) — `LIMIT`, `ORDER BY`
- [05.02 · Кванторы и три возможных ответа](module-05/lesson-02-quantified/lecture/01-three-values.md) — `ANY`, `SOME`, `ALL`
- [05.02 · Пропуски по обе стороны и сравнение пар](module-05/lesson-02-quantified/lecture/02-membership.md) — `IN`, `NOT IN`, `ROW`
- [05.03 · Свидетель и антисоединение](module-05/lesson-03-exists/lecture/01-witnesses.md) — `EXISTS`, `NOT EXISTS`
- [05.03 · Все участники и отсутствие нарушений](module-05/lesson-03-exists/lecture/02-universality.md) — `NOT EXISTS`
- [05.04 · Интерфейс вложенной выборки](module-05/lesson-04-derived-tables/lecture/01-namespace.md) — `FROM`, `AS`
- [05.04 · Независимые факты и сохранение ключа](module-05/lesson-04-derived-tables/lecture/02-independent.md) — `JOIN`, `GROUP BY`
- [05.04 · Одна версия события перед сборкой списка](module-05/lesson-04-derived-tables/lecture/03-revisions.md) — `DISTINCT ON`, `array_agg`, фильтр до и после выбора версии
- [05.05 · Видимость и мощность зависимого источника](module-05/lesson-05-lateral/lecture/01-scope.md) — `LATERAL`, `LEFT JOIN`
- [05.05 · Чей предел и чьи ничьи](module-05/lesson-05-lateral/lecture/02-selection.md) — `LIMIT`, `FETCH WITH TIES`
- [05.06 · Арифметика кратностей](module-05/lesson-06-set-operations/lecture/01-counts.md) — `UNION`, `INTERSECT`, `EXCEPT`, `ALL`
- [05.06 · Позиции, типы и область сортировки](module-05/lesson-06-set-operations/lecture/02-precedence.md) — `ORDER BY`, `LIMIT`
- [05.07 · Нужен факт, пара или представитель](module-05/lesson-07-equivalence/lecture/01-contracts.md) — `JOIN`, `EXISTS`, `LATERAL`
- [05.07 · Направленная сверка с повторами](module-05/lesson-07-equivalence/lecture/02-verification.md) — `EXCEPT ALL`

## 06. Табличные выражения и рекурсия

- [06.01 · Имена, зависимости и граница команды](module-06/lesson-01-named-stages/lecture/01-namespace.md) — `WITH`, `CTE`
- [06.01 · Сверка двух независимых потоков](module-06/lesson-01-named-stages/lecture/02-grain.md) — `GROUP BY`
- [06.02 · Условия встраивания в основной запрос](module-06/lesson-02-materialization/lecture/01-folding.md) — `MATERIALIZED`, `NOT MATERIALIZED`
- [06.02 · Цена повторного использования](module-06/lesson-02-materialization/lecture/02-reuse.md) — `CTE Scan`
- [06.03 · Начальное множество и шаг перехода](module-06/lesson-03-recursion/lecture/01-iteration.md) — `WITH RECURSIVE`, `UNION ALL`
- [06.03 · Глубина, направление и кратность пути](module-06/lesson-03-recursion/lecture/02-hierarchy.md) — `parent_id`
- [06.04 · Условие повтора относится к пути](module-06/lesson-04-graph-search/lecture/01-visited.md) — `CYCLE`
- [06.04 · Путь, уровень и ключ выдачи](module-06/lesson-04-graph-search/lecture/02-presentation.md) — `SEARCH DEPTH FIRST`, `SEARCH BREADTH FIRST`
- [06.05 · Календарь и принадлежность события](module-06/lesson-05-report-contracts/lecture/01-specification.md) — `WITH`
- [06.05 · Проверки и границы повторного использования](module-06/lesson-05-report-contracts/lecture/02-reconciliation.md) — `VIEW`

## 07. Оконные функции

- [07.01 · Опорная строка и раздел](module-07/lesson-01-window-model/lecture/01-partitions.md) — `OVER`, `PARTITION BY`
- [07.01 · Порядок расчета и расположение фильтра](module-07/lesson-01-window-model/lecture/02-scope.md) — `WHERE`, `GROUP BY`
- [07.02 · Ровно столько строк или все победители](module-07/lesson-02-ranking/lecture/01-peers.md) — `row_number`, `rank`, `dense_rank`
- [07.02 · Позиция в распределении и корзины](module-07/lesson-02-ranking/lecture/02-distribution.md) — `ntile`, `percent_rank`, `cume_dist`
- [07.03 · Три единицы отсчета](module-07/lesson-03-frames/lecture/01-units.md) — `ROWS`, `GROUPS`, `RANGE`
- [07.03 · Когда разные границы дают один ответ](module-07/lesson-03-frames/lecture/01-units.md#когда-разные-границы-дают-один-ответ) — плотные серии и разрывы между группами
- [07.03 · Накопление списка](module-07/lesson-03-frames/lecture/01-units.md#список-с-начала-истории) — `array_agg` и `OVER`
- [07.03 · Кого исключить после выбора границ](module-07/lesson-03-frames/lecture/02-exclusions.md) — `EXCLUDE`
- [07.04 · Смещение относительно текущей позиции](module-07/lesson-04-navigation/lecture/01-offsets.md) — `lag`, `lead`
- [07.04 · Из версий в периоды действия](module-07/lesson-04-navigation/lecture/01-offsets.md#из-версий-в-периоды-действия) — `lead`, `daterange`, `DISTINCT ON`
- [07.04 · Край рамки и край всей истории](module-07/lesson-04-navigation/lecture/02-endpoints.md) — `first_value`, `last_value`, `nth_value`
- [07.05 · Пошаговый итог и доля](module-07/lesson-05-rolling-totals/lecture/01-running.md) — `sum OVER`
- [07.05 · Окно наблюдений и календарное окно](module-07/lesson-05-rolling-totals/lecture/02-calendar.md) — `interval`, `RANGE`
- [07.06 · Имя окна и копирование спецификации](module-07/lesson-06-named-windows/lecture/01-definitions.md) — `WINDOW`
- [07.06 · Группы, устранение повторов и страницы](module-07/lesson-06-named-windows/lecture/02-levels.md) — `DISTINCT`, `LIMIT`
- [07.07 · Один представитель и несколько победителей](module-07/lesson-07-event-patterns/lecture/01-winners.md) — `top-N`
- [07.07 · Острова последовательных дат](module-07/lesson-07-event-patterns/lecture/02-islands.md) — `gaps and islands`
- [07.07 · Разрывы и сессии событий](module-07/lesson-07-event-patterns/lecture/03-sessions.md) — `lag`

## 08. Изменение данных

- [08.01 · Песочница и граница отката](module-08/lesson-01-insert/lecture/01-scope.md) — `BEGIN`, `SAVEPOINT`, `ROLLBACK`
- [08.01 · Пропуск столбца и явное значение](module-08/lesson-01-insert/lecture/02-values.md) — `INSERT`, `DEFAULT`, `IDENTITY`
- [08.01 · Присвоение и явное приведение](module-08/lesson-01-insert/lecture/02-values.md#присвоение-и-явное-приведение) — `varchar(n)`, `numeric(p,s)`, `22001`, `22003`, `42804`
- [08.01 · Поток строк и владение номером](module-08/lesson-01-insert/lecture/03-source.md) — `INSERT SELECT`
- [08.02 · Одновременное присваивание](module-08/lesson-02-update/lecture/01-set.md) — `UPDATE SET`
- [08.02 · Одна цель и несколько событий](module-08/lesson-02-update/lecture/02-source.md) — `UPDATE FROM`
- [08.02 · Запись по пути в документе](module-08/lesson-02-update/lecture/03-json-path.md) — `UPDATE`, `jsonb_set`, `jsonb_set_lax`, `#>`, `IS DISTINCT FROM`
- [08.03 · Множество удаляемых ключей](module-08/lesson-03-delete/lecture/01-targets.md) — `DELETE USING`
- [08.03 · Выбор действия и граница таблицы](module-08/lesson-03-delete/lecture/02-truncate.md) — `TRUNCATE`, `CASCADE`
- [08.04 · Старое и новое состояние](module-08/lesson-04-returning/lecture/01-versions.md) — `RETURNING`, `OLD`, `NEW`
- [08.04 · Обмен через результат и общий снимок](module-08/lesson-04-returning/lecture/02-pipeline.md) — `WITH`, `RETURNING`
- [08.05 · Ключ конфликта и кандидат на вставку](module-08/lesson-05-upsert/lecture/01-conflict.md) — `ON CONFLICT`, `EXCLUDED`
- [08.05 · Сопоставление и первая применимая ветвь](module-08/lesson-05-upsert/lecture/02-merge.md) — `MERGE`
- [08.06 · Серверный и клиентский ввод](module-08/lesson-06-copy/lecture/01-channel.md) — `COPY`, `\copy`, `STDIN`, `STDOUT`
- [08.06 · Ошибка строки и судьба партии](module-08/lesson-06-copy/lecture/02-failures.md) — `ON_ERROR`, `REJECT_LIMIT`
- [08.07 · Конечный поток и распределение](module-08/lesson-07-data-generator/lecture/01-series.md) — `generate_series`
- [08.07 · Повторяемость и восстановление](module-08/lesson-07-data-generator/lecture/02-seed.md) — `random`, `setseed`
- [08.07 · Данные для следующих модулей](module-08/lesson-07-data-generator/lecture/03-contract.md) — `ANALYZE`, `sandbox.events`, `workloads_ok`, `full_sample_ok`
- [08.07 · Структура и начальные индексы](module-08/lesson-07-data-generator/lecture/03-contract.md#проверка-исходной-таблицы) — `primary_key_ok`, `initial_indexes_ok`, `NOT VALID`; [повторяемость загрузки](module-08/lesson-07-data-generator/lecture/03-contract.md#сверка-двух-загрузок)

## 09. Схема и проектирование

- [09.01 · Происхождение значения](module-09/lesson-01-table-definition/lecture/01-definitions.md) — `CREATE TABLE`, `DEFAULT`
- [09.01 · Ограничения денежной суммы](module-09/lesson-01-table-definition/lecture/01-definitions.md#ограничения-денежной-суммы) — `numeric`, `NaN`, `CHECK`, потеря точности
- [09.01 · Номер, последовательность и ключ](module-09/lesson-01-table-definition/lecture/02-identity.md) — `IDENTITY`, `serial`
- [09.01 · Хранимое и виртуальное вычисление](module-09/lesson-01-table-definition/lecture/03-generated.md) — `GENERATED`, `STORED`, `VIRTUAL`
- [09.02 · Предикат для одной строки](module-09/lesson-02-constraints/lecture/01-checks.md) — `NOT NULL`, `CHECK`
- [09.02 · Ключи и несколько пропусков](module-09/lesson-02-constraints/lecture/02-keys.md) — `PRIMARY KEY`, `UNIQUE`, `NULLS NOT DISTINCT`
- [09.03 · На что ссылается строка](module-09/lesson-03-foreign-keys/lecture/01-target.md) — `FOREIGN KEY`, `REFERENCES`
- [09.03 · Действие на стороне родителя](module-09/lesson-03-foreign-keys/lecture/02-actions.md) — `ON DELETE`, `ON UPDATE`
- [09.03 · Что значит отложить проверку](module-09/lesson-03-foreign-keys/lecture/03-timing.md) — `DEFERRABLE`, `INITIALLY DEFERRED`
- [09.03 · Почему ссылка на родителя допускает цикл](module-09/lesson-03-foreign-keys/lecture/04-parent.md) — самоссылка, достижимость, `WITH RECURSIVE`, `UNION`
- [09.04 · Что значит конфликт](module-09/lesson-04-exclusion/lecture/01-invariants.md) — `EXCLUDE`, `GiST`
- [09.04 · Ресурс и покрытие во времени](module-09/lesson-04-exclusion/lecture/02-temporal.md) — `WITHOUT OVERLAPS`, `PERIOD`
- [09.05 · Три разных цены изменения](module-09/lesson-05-schema-evolution/lecture/01-defaults.md) — `ALTER TABLE`, `DEFAULT`
- [09.05 · Проверка старых данных по этапам](module-09/lesson-05-schema-evolution/lecture/02-validation.md) — `NOT VALID`, `VALIDATE CONSTRAINT`
- [09.05 · Изменение смысла и типа](module-09/lesson-05-schema-evolution/lecture/03-conversion.md) — `ALTER TYPE`, `USING`
- [09.06 · Что определяет факт](module-09/lesson-06-normalization/lecture/01-dependencies.md) — `FD`
- [09.06 · От повторений к отношениям](module-09/lesson-06-normalization/lecture/02-forms.md) — `1NF`, `2NF`, `3NF`, `BCNF`
- [09.06 · Два времени и цена продажи](module-09/lesson-06-normalization/lecture/03-history.md) — `unit_price`
- [09.07 · Как выбирается объект](module-09/lesson-07-schema-views/lecture/01-namespaces.md) — `SCHEMA`, `search_path`
- [09.07 · Права, фильтр и запись](module-09/lesson-07-schema-views/lecture/02-views.md) — `VIEW`, `CHECK OPTION`
- [09.07 · Когда отчет устаревает](module-09/lesson-07-schema-views/lecture/03-snapshots.md) — `MATERIALIZED VIEW`, `REFRESH`
- [09.08 · Повторяемое правило значения](module-09/lesson-08-custom-types/lecture/01-domains.md) — `DOMAIN`
- [09.08 · Тип строки и его ограничения](module-09/lesson-08-custom-types/lecture/02-records.md) — `ROW`, `composite`
- [09.08 · Закрытый набор и цена изменения](module-09/lesson-08-custom-types/lecture/03-enumeration.md) — `enum`

## 10. Транзакции и конкурентный доступ

- [10.01 · Что именно фиксируется](module-10/lesson-01-boundaries/lecture/01-boundary.md) — `BEGIN`, `COMMIT`, `ROLLBACK`
- [10.01 · Точка сохранения и протокол отказа](module-10/lesson-01-boundaries/lecture/02-recovery.md) — `SAVEPOINT`, `ROLLBACK TO`
- [10.02 · Старая и новая версии](module-10/lesson-02-mvcc/lecture/01-versions.md) — `ACID`, `MVCC`, `xmin`, `xmax`
- [10.02 · Опыт с двумя снимками](module-10/lesson-02-mvcc/lecture/02-snapshot.md) — `snapshot`
- [10.03 · Границы чтения](module-10/lesson-03-isolation/lecture/01-snapshots.md) — `READ UNCOMMITTED`, `READ COMMITTED`, `REPEATABLE READ`
- [10.03 · Перекос записи и потерянное обновление](module-10/lesson-03-isolation/lecture/02-decisions.md) — `SERIALIZABLE`, `SSI`, `40001`
- [10.03 · Что увидит запись после ожидания](module-10/lesson-03-isolation/lecture/03-recheck.md) — проверка версии, история, `ON CONFLICT`, `MERGE`, `23505`
- [10.04 · Что с чем несовместимо](module-10/lesson-04-locking/lecture/01-conflicts.md) — `FOR UPDATE`, `FOR SHARE`, `LOCK`
- [10.04 · Ожидание, пропуск и аренда](module-10/lesson-04-locking/lecture/02-work.md) — `NOWAIT`, `SKIP LOCKED`
- [10.04 · Ожидания при проверке ограничений](module-10/lesson-04-locking/lecture/03-constraints.md) — `FOREIGN KEY`, `EXCLUDE`, `23503`, `23P01`
- [10.05 · Почему ожидание не заканчивается](module-10/lesson-05-deadlocks/lecture/01-cycle.md) — `deadlock`, `40P01`
- [10.05 · Четыре разных ограничения времени](module-10/lesson-05-deadlocks/lecture/02-limits.md) — `lock_timeout`, `statement_timeout`
- [10.06 · Возраст и состояние](module-10/lesson-06-observation/lecture/01-activity.md) — `pg_stat_activity`
- [10.06 · Восстановление цепочки](module-10/lesson-06-observation/lecture/02-waits.md) — `pg_locks`, `pg_blocking_pids`
- [10.07 · Договорные блокировки](module-10/lesson-07-coordination/lecture/01-advisory.md) — `advisory lock`
- [10.07 · Сигнал о доступной работе](module-10/lesson-07-coordination/lecture/02-notify.md) — `LISTEN`, `NOTIFY`
- [10.07 · Граница однократного эффекта](module-10/lesson-07-coordination/lecture/03-delivery.md) — `outbox`

## 11. Хранение и индексы

- [11.01 · Как найти версию строки](module-11/lesson-01-heap-pages/lecture/01-heap.md) — `heap`, `ctid`
- [11.01 · Из чего сложился размер](module-11/lesson-01-heap-pages/lecture/02-toast.md) — `TOAST`
- [11.01 · Цена новой версии](module-11/lesson-01-heap-pages/lecture/03-hot.md) — `HOT`, `visibility map`
- [11.02 · Путь к упорядоченному диапазону](module-11/lesson-02-btree-order/lecture/01-tree.md) — `B-tree`, `ASC`, `DESC`
- [11.02 · Ключ, полезная нагрузка и видимость](module-11/lesson-02-btree-order/lecture/02-covering.md) — `INCLUDE`, `Index Only Scan`
- [11.03 · Порядок ключей и повторный поиск](module-11/lesson-03-index-keys/lecture/01-prefix.md) — `skip scan`
- [11.03 · Поиск последней строки для каждого ключа](module-11/lesson-03-index-keys/lecture/01-prefix.md#поиск-последней-строки-для-каждого-ключа) — `LATERAL`, `ORDER BY`, `LIMIT`, `INCLUDE`
- [11.03 · Когда достаточно части строк](module-11/lesson-03-index-keys/lecture/02-predicate.md) — `partial index`
- [11.03 · По какому значению сравнивать](module-11/lesson-03-index-keys/lecture/03-expression.md) — `expression index`, `lower`
- [11.04 · Обратное отображение элементов](module-11/lesson-04-access-methods/lecture/01-inverted.md) — `GIN`, `jsonb`
- [11.04 · Области и ближайшие соседи](module-11/lesson-04-access-methods/lecture/02-space.md) — `GiST`, `SP-GiST`
- [11.04 · Сколько страниц можно пропустить](module-11/lesson-04-access-methods/lecture/03-summaries.md) — `BRIN`, `hash`
- [11.05 · От текста к поисковому условию](module-11/lesson-05-full-text/lecture/01-lexemes.md) — `tsvector`, `tsquery`
- [11.05 · Веса, фразы между полями и ранжирование](module-11/lesson-05-full-text/lecture/02-ranking.md) — `ts_rank`, `websearch_to_tsquery`
- [11.05 · Как искать кандидатов](module-11/lesson-05-full-text/lecture/03-search-index.md) — `GIN`, `pg_trgm`
- [11.06 · Счетчики, размер и смысл](module-11/lesson-06-index-lifecycle/lecture/01-counters.md) — `pg_stat_user_indexes`, `pg_total_relation_size`, `pg_table_size`, `pg_indexes_size`, `pg_size_pretty`
- [11.06 · Этапы построения без долгого запрета записи](module-11/lesson-06-index-lifecycle/lecture/02-concurrent.md) — `CREATE INDEX CONCURRENTLY`

## 12. Планы и оптимизация

- [12.01 · Затраты на первую строку и на весь результат](module-12/lesson-01-estimates/lecture/01-cost.md) — `cost`, `rows`, `width`
- [12.01 · Где планировщик берет распределение](module-12/lesson-01-estimates/lecture/02-stats.md) — `pg_stats`, `pg_class`
- [12.02 · Как читать родителя и повторный вызов](module-12/lesson-02-explain/lecture/01-tree.md) — `EXPLAIN ANALYZE`, `loops`
- [12.02 · Какие расходы попадают в измерение](module-12/lesson-02-explain/lecture/02-measurements.md) — `BUFFERS`, `TIMING`, `SERIALIZE`
- [12.03 · Пути доступа и места фильтрации](module-12/lesson-03-operators/lecture/01-scans.md) — `Seq Scan`, `Bitmap Heap Scan`
- [12.03 · Как исполнитель соединяет потоки](module-12/lesson-03-operators/lecture/02-joins.md) — `Nested Loop`, `Hash Join`, `Merge Join`, `Memoize`, [параметр `LATERAL`](module-12/lesson-03-operators/lecture/02-joins.md#параметр-внутреннего-поиска)
- [12.03 · Сортировка, группировка и окна](module-12/lesson-03-operators/lecture/03-order.md) — `Sort`, `HashAggregate`, `GroupAggregate`, `MixedAggregate`, `HAVING`, `WindowAgg`
- [12.03 · Как планировщик выбирает порядок соединений](module-12/lesson-03-operators/lecture/04-join-order.md) — `join_collapse_limit`, `from_collapse_limit`
- [12.03 · Подзапрос в дереве выполнения](module-12/lesson-03-operators/lecture/05-subplans.md) — `InitPlan`, `SubPlan`, `hashed SubPlan`, `Semi Join`, `Anti Join`
- [12.03 · Повторы, множества и рабочая таблица](module-12/lesson-03-operators/lecture/06-set-plans.md) — `Unique`, `Append`, `HashSetOp`, `Recursive Union`, `WorkTable Scan`
- [12.04 · Когда разбиение условия меняет ответ](module-12/lesson-04-rewrites/lecture/01-equivalence.md) — `OR`, `UNION ALL`
- [12.04 · Сравнимые выражения и известность значения](module-12/lesson-04-rewrites/lecture/02-access.md) — `PREPARE`, `GENERIC_PLAN`
- [12.05 · Зависимые условия в одной таблице](module-12/lesson-05-tuning/lecture/01-multivariate.md) — `CREATE STATISTICS`
- [12.05 · Где заканчивается оперативная память](module-12/lesson-05-tuning/lecture/02-memory.md) — `work_mem`
- [12.05 · Рабочие процессы и компиляция](module-12/lesson-05-tuning/lecture/03-parallel.md) — `Gather`, `JIT`
- [12.06 · Протокол воспроизводимого сравнения](module-12/lesson-06-benchmark/lecture/01-protocol.md) — `EXPLAIN`
- [12.06 · Сравнение в масштабе одной и многих строк](module-12/lesson-06-benchmark/lecture/02-case.md) — `A/B`
- [12.06 · Один запрос и суммарная нагрузка](module-12/lesson-06-benchmark/lecture/03-workload.md) — `pg_stat_statements`, `auto_explain`

## 13. Серверная логика

- [13.01 · Входные аргументы и скалярный выход](module-13/lesson-01-sql-functions/lecture/01-signature.md) — `CREATE FUNCTION`, `LANGUAGE SQL`
- [13.01 · Строки как результат вызова](module-13/lesson-01-sql-functions/lecture/02-sets.md) — `RETURNS TABLE`, `SETOF`
- [13.02 · Изменчивость и снимок](module-13/lesson-02-attributes/lecture/01-volatility.md) — `IMMUTABLE`, `STABLE`, `VOLATILE`
- [13.02 · Пропуски и параллельное исполнение](module-13/lesson-02-attributes/lecture/02-safety.md) — `STRICT`, `PARALLEL SAFE`
- [13.03 · Переменные и получение строк](module-13/lesson-03-plpgsql/lecture/01-blocks.md) — `PL/pgSQL`, `DECLARE`, `INTO`
- [13.03 · Циклы и накопление результата](module-13/lesson-03-plpgsql/lecture/02-control.md) — `IF`, `LOOP`, `RETURN QUERY`
- [13.03 · Состояние после исключения](module-13/lesson-03-plpgsql/lecture/03-errors.md) — `RAISE`, `EXCEPTION`, `GET STACKED DIAGNOSTICS`
- [13.04 · Вызов и результат процедуры](module-13/lesson-04-procedures/lecture/01-call.md) — `CREATE PROCEDURE`, `CALL`
- [13.04 · Право завершить транзакцию](module-13/lesson-04-procedures/lecture/02-boundaries.md) — `COMMIT`, `ROLLBACK`
- [13.05 · Когда и сколько раз срабатывает триггер](module-13/lesson-05-triggers/lecture/01-events.md) — `CREATE TRIGGER`, `BEFORE`, `AFTER`, `INSTEAD OF`
- [13.05 · Согласованный журнал двух образов](module-13/lesson-05-triggers/lecture/02-history.md) — `OLD`, `NEW`
- [13.05 · Как отклонить цикл при записи](module-13/lesson-05-triggers/lecture/03-forest.md) — `AFTER STATEMENT`, `SERIALIZABLE`, `40001`, `23514`
- [13.05 · Событие в таблице и уведомление из триггера](module-13/lesson-05-triggers/lecture/04-signal.md) — `PERFORM pg_notify`, `LISTEN`, `UNLISTEN`, фиксация и повторное чтение
- [13.06 · Позиция и время жизни курсора](module-13/lesson-06-cursors/lecture/01-portal.md) — `CURSOR`, `FETCH`, `MOVE`
- [13.06 · Обработка на стороне сервера](module-13/lesson-06-cursors/lecture/02-loops.md) — `FOR`, `refcursor`
- [13.07 · Значения, имена и фрагменты синтаксиса](module-13/lesson-07-safe-functions/lecture/01-names.md) — `EXECUTE`, `format`, `USING`
- [13.07 · Контекст полномочий и публикация](module-13/lesson-07-safe-functions/lecture/02-authority.md) — `SECURITY DEFINER`, `search_path`

## 14. Администрирование и безопасность

- [14.01 · Как раздать права группе](module-14/lesson-01-roles/lecture/01-membership.md) — `ROLE`, `INHERIT`, `SET ROLE`
- [14.01 · Цепочка разрешений и права по умолчанию](module-14/lesson-01-roles/lecture/02-object-rights.md) — `GRANT`, `REVOKE`, `ALTER DEFAULT PRIVILEGES`
- [14.02 · От сокета до первой записи](module-14/lesson-02-connections/lecture/01-routing.md) — `pg_hba.conf`, `SCRAM`
- [14.02 · Профиль клиента и емкость пула](module-14/lesson-02-connections/lecture/02-client.md) — `TLS`, `sslmode`, `pg_service`
- [14.02 · Какой участок соединения видит сервер](module-14/lesson-02-connections/lecture/03-transport.md) — `pg_stat_ssl`, `pg_stat_gssapi`, PID и видимость соединения
- [14.03 · Две проверки одной строки](module-14/lesson-03-row-security/lecture/01-policies.md) — `RLS`, `CREATE POLICY`, `WITH CHECK`
- [14.03 · Проверка от лица обычного исполнителя](module-14/lesson-03-row-security/lecture/02-owner.md) — `FORCE ROW LEVEL SECURITY`, `BYPASSRLS`
- [14.04 · Уровни, применение и возврат](module-14/lesson-04-configuration/lecture/01-source.md) — `pg_settings`, `reload`, `current_setting`, `pg_size_bytes`
- [14.04 · Память и запись грязных страниц](module-14/lesson-04-configuration/lecture/02-budget.md) — `shared_buffers`, `work_mem`
- [14.05 · Когда версия освобождается](module-14/lesson-05-vacuum/lecture/01-space.md) — `VACUUM`, `VACUUM FULL`
- [14.05 · Когда просыпается очистка](module-14/lesson-05-vacuum/lecture/02-thresholds.md) — `autovacuum`
- [14.05 · Возраст транзакций и защита от оборачивания](module-14/lesson-05-vacuum/lecture/03-freeze.md) — `freeze`, `wraparound`
- [14.06 · Запаздывание статистики и порог анализа](module-14/lesson-06-statistics/lecture/01-schedule.md) — `ANALYZE`
- [14.06 · Выборка, целевая детализация и цена](module-14/lesson-06-statistics/lecture/02-sample.md) — `pg_stats`, `statistics_target`
- [14.07 · Что происходит сейчас](module-14/lesson-07-observability/lecture/01-now.md) — `pg_stat_activity`, `pg_locks`
- [14.07 · Как сравнивать два интервала](module-14/lesson-07-observability/lecture/02-counters.md) — `pg_stat_statements`
- [14.07 · Безопасный сбор планов и журналов](module-14/lesson-07-observability/lecture/03-evidence.md) — `auto_explain`

## 15. Эксплуатация и итоговая работа

- [15.01 · Запись страницы и запись журнала](module-15/lesson-01-wal-durability/lecture/01-ordering.md) — `WAL`, `LSN`, `fsync`
- [15.01 · Где именно ждет фиксация](module-15/lesson-01-wal-durability/lecture/02-guarantees.md) — `synchronous_commit`
- [15.01 · Рубеж локальной фиксации](module-15/lesson-01-wal-durability/lecture/02-guarantees.md#рубеж-локальной-фиксации) — `pg_current_wal_flush_lsn()`, контрольный маркер
- [15.01 · Контрольные точки и объем журнала](module-15/lesson-01-wal-durability/lecture/03-checkpoints.md) — `checkpoint`
- [15.02 · Логическое восстановление и зависимости](module-15/lesson-02-backups/lecture/01-logical.md) — `pg_dump`, `pg_restore`
- [15.02 · Состояние последовательности после переноса](module-15/lesson-02-backups/lecture/01-logical.md#состояние-последовательности-после-переноса) — `pg_get_serial_sequence`, `pg_sequences`, `last_value`, `is_called`, `CACHE`
- [15.02 · Базовая копия и непрерывность журнала](module-15/lesson-02-backups/lecture/02-physical.md) — `pg_basebackup`, `pg_verifybackup`
- [15.02 · Выбор точки и проверка возврата](module-15/lesson-02-backups/lecture/03-recovery.md) — `PITR`, `restore_command`
- [15.02 · Остановка по времени фиксации](module-15/lesson-02-backups/lecture/03-recovery.md#остановка-по-времени-фиксации) — `track_commit_timestamp`, `pg_xact_commit_timestamp()`, `recovery_target_time`, `recovery_target_inclusive`, `recovery_target_action`, сверка прав через `SET ROLE`
- [15.03 · Поток и воспроизведение](module-15/lesson-03-replication/lecture/01-streaming.md) — `streaming replication`
- [15.03 · Пауза применения](module-15/lesson-03-replication/lecture/01-streaming.md#пауза-применения) — `pg_wal_replay_pause()`, `pg_get_wal_replay_pause_state()`, `pg_last_wal_receive_lsn()`, `pg_last_wal_replay_lsn()`, `pg_wal_replay_resume()`
- [15.03 · Удержание и конфликты очистки](module-15/lesson-03-replication/lecture/02-retention.md) — `replication slot`
- [15.03 · Подписка на изменения строк](module-15/lesson-03-replication/lecture/03-logical.md) — `PUBLICATION`, `SUBSCRIPTION`
- [15.04 · Право записи и сетевое разделение](module-15/lesson-04-high-availability/lecture/01-authority.md) — `Patroni`, `fencing`
- [15.04 · Как восстановить единственную линию записи](module-15/lesson-04-high-availability/lecture/02-switch.md) — `failover`, `switchover`
- [15.04 · Два запрета на повышение](module-15/lesson-04-high-availability/lecture/02-switch.md#два-запрета-на-повышение) — `pg_control_checkpoint()`, `pg_ctl promote`, общая история WAL
- [15.04 · Как приложение находит сервер](module-15/lesson-04-high-availability/lecture/03-pool.md) — `PgBouncer`
- [15.05 · Ключ и граница секции](module-15/lesson-05-partitioning/lecture/01-routing.md) — `PARTITION BY`, `RANGE`, `LIST`, `HASH`
- [15.05 · Пропуск секций и поиск внутри них](module-15/lesson-05-partitioning/lecture/02-pruning.md) — `partition pruning`
- [15.05 · Присоединение и вывод из эксплуатации](module-15/lesson-05-partitioning/lecture/03-lifecycle.md) — `ATTACH PARTITION`, `DETACH PARTITION`
- [15.06 · Что именно установлено](module-15/lesson-06-extensions/lecture/01-lifecycle.md) — `CREATE EXTENSION`, `trusted`, `btree_gist`, `pg_trgm`
- [15.06 · Удаленное чтение и согласованность](module-15/lesson-06-extensions/lecture/02-foreign.md) — `postgres_fdw`
- [15.06 · География и временные ряды](module-15/lesson-06-extensions/lecture/03-specialized.md) — `PostGIS`, `TimescaleDB`
- [15.07 · Что меняет номер версии](module-15/lesson-07-upgrades/lecture/01-versions.md) — `minor`, `major`
- [15.07 · Сравнение путей перехода](module-15/lesson-07-upgrades/lecture/02-paths.md) — `pg_upgrade`
- [15.07 · Приёмка логического переноса](module-15/lesson-07-upgrades/lecture/02-paths.md#приёмка-логического-переноса) — `pg_dump -Fc`, `pg_restore --single-transaction`, `default_transaction_read_only`
- [15.07 · Что проверять после переноса](module-15/lesson-07-upgrades/lecture/03-validate.md) — `vacuumdb`
- [15.07 · Договор между типом и клиентом](module-15/lesson-07-upgrades/lecture/03-validate.md#договор-между-типом-и-клиентом) — `pg_attribute`, `pg_enum`, `format_type`, `RowDescription`, `PQftype`, `PQfmod`
- [15.08 · Контракт финансового отчета](module-15/lesson-08-capstone/lecture/01-policy.md) — `academy`
- [15.08 · Доказательство на независимых входах](module-15/lesson-08-capstone/lecture/02-evidence.md) — `SQL`
- [15.08 · Воспроизводимость выпуска](module-15/lesson-08-capstone/lecture/03-delivery.md) — `RPO`, `RTO`
- [15.08 · Независимые проверки и границы отчетного месяца](module-15/lesson-08-capstone/lecture/04-controls.md) — компенсирующие ошибки, равенство по ключам, изоляция валют, месяц UTC
- [15.08 · Приемка отчета и разбор сбоя](module-15/lesson-08-capstone/lecture/05-acceptance.md) — повтор, получатель, отзыв, `recovery_target_inclusive`, защита проекта

## Как поддерживать этот файл
- Указатель обновляется **в том же шаге**, что и выпуск урока. Урок без записей в указателе считается невыпущенным.
- Тема, переехавшая из *упомянуто* в **разобрано**, переносится в тематический раздел, а не дублируется.
- Ссылки ведут в файлы `lecture/`, а не в разделы `summary.md`: выжимка не является справочником.
