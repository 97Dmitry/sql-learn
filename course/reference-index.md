# Указатель тем и конструкций SQL

Найди в указателе команду, оператор или функцию. Ссылка ведёт к объяснению и примерам в лекции. Краткие правила и таблицы собраны в [справочнике](reference/README.md). Для последовательного изучения открой [программу курса](00-overview.md).

## 01. Выборка данных из одной таблицы

### 01.01. Столбцы и выражения

- [Первый запрос к таблице](module-01/lesson-01-select-core/lecture/00-orientation.md) — `SELECT`, `FROM`, имя схемы и таблицы
- [Имена столбцов и таблиц](module-01/lesson-01-select-core/lecture/01-query-skeleton.md#псевдонимы-столбцов-и-таблиц) — псевдонимы, `AS`, `*`
- [Имена и литералы](module-01/lesson-01-select-core/lecture/01-query-skeleton.md#имена-и-литералы) — кавычки, регистр, апострофы
- [Таблица из значений](module-01/lesson-01-select-core/lecture/01-query-skeleton.md#таблица-из-значений-values) — `VALUES`
- [Откуда берутся строки результата](module-01/lesson-01-select-core/lecture/02-logical-model.md) — повторы, пустая таблица, `SELECT` без `FROM`
- [Логический порядок обработки запроса](module-01/lesson-01-select-core/lecture/02-logical-model.md#логический-порядок-обработки-запроса) и [время вычисления выражений](module-01/lesson-01-select-core/lecture/02-logical-model.md#когда-postgresql-вычисляет-выражения)
- [Вычисления в SELECT](module-01/lesson-01-select-core/lecture/03-select-expressions.md) — арифметические выражения, [сравнения](module-01/lesson-01-select-core/lecture/03-select-expressions.md#сравнения), `boolean`
- [Условные выражения](module-01/lesson-01-select-core/lecture/03-select-expressions.md#условные-значения-case) — две формы `CASE`, порядок проверки условий, `ELSE`, выбор общего типа
- [Вычисления с NULL](module-01/lesson-01-select-core/lecture/03-select-expressions.md#null-в-вычисляемых-выражениях) — соединение строк, `||`, `concat`, `concat_ws`
- [Даты и части строки](module-01/lesson-01-select-core/lecture/03-select-expressions.md#даты-и-части-строки) — `DateStyle`, `split_part`
- [Где можно использовать псевдоним](module-01/lesson-01-select-core/lecture/03-select-expressions.md#видимость-псевдонимов) — совпадение с именем столбца таблицы, `ORDER BY`, `GROUP BY`
- [Имена таблиц и комментарии](module-01/lesson-01-select-core/lecture/04-sql-file-discipline.md) — `search_path`, `--`, `/* ... */`
- [Проверка результата](module-01/lesson-01-select-core/lecture/05-result-contract.md) — состав столбцов, число и порядок строк
- [Ошибки в именах и выражениях](module-01/lesson-01-select-core/lecture/06-pitfalls.md) — пропущенная запятая, `SQLSTATE`, `42703`, `42P01`, `42601`

### 01.02. Отбор строк

- [Условие отбора](module-01/lesson-02-where-null/lecture/01-where-and-null.md) — `WHERE`, `boolean`, трёхзначная логика, `TRUE`, `FALSE`, `UNKNOWN`
- [Проверка на пропуск](module-01/lesson-02-where-null/lecture/01-where-and-null.md#как-проверить-указано-ли-значение) — `IS NULL`, `IS NOT NULL`; [проверка логического значения](module-01/lesson-02-where-null/lecture/01-where-and-null.md#проверка-результата-условия) — `IS NOT TRUE`
- [Составные условия](module-01/lesson-02-where-null/lecture/02-compound.md) — приоритет операций, [таблицы истинности AND и OR](module-01/lesson-02-where-null/lecture/02-compound.md#таблицы-истинности-and-и-or), [отрицание и NULL](module-01/lesson-02-where-null/lecture/02-compound.md#not-и-null)

### 01.03. Поиск по шаблону

- [Сравнение текста с шаблоном](module-01/lesson-03-text-patterns/lecture/01-matching.md) — `LIKE`, `ILIKE`, `%`, `_`, регистр букв
- [Поиск символов шаблона в тексте](module-01/lesson-03-text-patterns/lecture/02-escape.md) — `ESCAPE`, [обратная косая черта](module-01/lesson-03-text-patterns/lecture/02-escape.md#обратная-косая-черта-в-строковом-литерале), [правила сравнения строк в PostgreSQL 18](module-01/lesson-03-text-patterns/lecture/02-escape.md#правила-сравнения-текста-в-postgresql-18)

### 01.04. Диапазоны и периоды

- [Сравнение с границами диапазона](module-01/lesson-04-ranges/lecture/01-bounds.md) — `BETWEEN`, `NOT BETWEEN`, `BETWEEN SYMMETRIC`, `NULL` вместо границы
- [Начало и конец периода](module-01/lesson-04-ranges/lecture/02-periods.md) — полуинтервалы, `date`, `timestamp`, `timestamptz`, [часовой пояс сеанса](module-01/lesson-04-ranges/lecture/02-periods.md#часовой-пояс-и-границы-месяца)
- [Когда два периода пересекаются](module-01/lesson-04-ranges/lecture/02-periods.md#когда-два-периода-пересекаются) — общая граница, открытый срок

### 01.05. Сортировка

- [Порядок строк](module-01/lesson-05-ordering/lecture/01-order-by.md) — `ORDER BY`, `ASC`, `DESC`, `NULLS FIRST`, `NULLS LAST`, несколько столбцов сортировки
- [Выражения в ORDER BY](module-01/lesson-05-ordering/lecture/02-sort-expressions.md) — имя и номер столбца, псевдоним, [сортировка текста](module-01/lesson-05-ordering/lecture/02-sort-expressions.md#порядок-текста) с `COLLATE "C"`

### 01.06. Ограничение числа строк

- [Первые строки результата](module-01/lesson-06-pagination/lecture/01-limit-fetch.md) — `LIMIT`, `OFFSET`, `FETCH FIRST`, `FETCH NEXT`, `ROWS ONLY`
- [Равные значения на границе выборки](module-01/lesson-06-pagination/lecture/02-with-ties.md) — `WITH TIES`, влияние последнего столбца сортировки на состав результата
- [Вывод по страницам](module-01/lesson-06-pagination/lecture/03-pages.md) — неполная страница, сдвиг строк при изменении данных, [продолжение по ключу](module-01/lesson-06-pagination/lecture/03-pages.md#как-продолжить-после-строки)

### 01.07. Повторяющиеся строки

- [Какие строки считаются одинаковыми](module-01/lesson-07-distinct-and-duplicates/lecture/01-duplicates-and-projection.md) — сравнение по всем столбцам результата
- [Удаление повторов](module-01/lesson-07-distinct-and-duplicates/lecture/02-distinct.md) — `SELECT ALL`, `SELECT DISTINCT`, вычисляемые столбцы, `NULL`, `ORDER BY`, `LIMIT`
- [Выбор одной строки из каждой группы](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md) — `DISTINCT ON` в PostgreSQL, [первые выражения ORDER BY](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#правило-левого-префикса-order-by), [выбор при равенстве дат](module-01/lesson-07-distinct-and-duplicates/lecture/03-distinct-on.md#выбор-записи-при-одинаковых-датах)
- [Сравнение с учётом NULL](module-01/lesson-07-distinct-and-duplicates/lecture/04-is-distinct-from.md) — `IS DISTINCT FROM`, `IS NOT DISTINCT FROM`, `NOT IN`
- [Когда строки повторяются после соединения таблиц](module-01/lesson-07-distinct-and-duplicates/lecture/05-when-not-to-use.md) — выбор между `DISTINCT`, `DISTINCT ON` и группировкой

## 02. Типы данных и выражения

- [02.01 · Литерал, столбец и выбор оператора](module-02/lesson-01-type-resolution/lecture/01-inference.md) — `unknown`, `pg_typeof`, `CAST`, `::`
- [02.01 · Явное приведение, присваивание и ограничения типа](module-02/lesson-01-type-resolution/lecture/02-cast-context.md) — `pg_cast`, `typmod`, `information_schema.columns`
- [02.01 · Проверка текста перед преобразованием](module-02/lesson-01-type-resolution/lecture/03-validation.md) — `pg_input_error_info`, `pg_input_is_valid`, `SQLSTATE`
- [02.02 · Целочисленная арифметика и переполнение](module-02/lesson-02-numeric/lecture/01-integers.md) — `integer`, `int`, `bigint`, `div`, `mod`, `%`, `trunc`
- [02.02 · Точность и округление десятичных чисел](module-02/lesson-02-numeric/lecture/02-decimals.md) — `numeric`, `decimal`, `round`, `sign`, `sqrt`, `power`
- [02.02 · Приближенные числа, допуски и особые значения](module-02/lesson-02-numeric/lecture/03-approximate.md) — `float(p)`, `real`, `double precision`, `NaN`, `Infinity`
- [02.03 · Символы, байты и дополнение пробелами](module-02/lesson-03-text/lecture/01-storage.md) — `char`, `varchar`, `text`, `length`, `octet_length`, `bit_length`, `trim`, `substr`
- [02.03 · Нормализация Unicode, регистр и равенство](module-02/lesson-03-text/lecture/02-collation.md) — `COLLATE`, `normalize`, `NFC`, `initcap`
- [02.03 · Поиск по шаблону и регулярные выражения](module-02/lesson-03-text/lecture/03-patterns.md) — `LIKE`, `ILIKE`, `SIMILAR TO`, `strpos`, `regexp_like`, `regexp_match`, `regexp_matches`, `regexp_count`, `regexp_split_to_table`
- [02.03 · Соединение и разбиение строк](module-02/lesson-03-text/lecture/04-formatting.md) — `concat`, `concat_ws`, `format`, `split_part`, `string_to_array`, `string_to_table`, `lpad`, `rpad`, `reverse`, `translate`
- [02.04 · Выбор ветви CASE и тип результата](module-02/lesson-04-conditional/lecture/01-case.md) — `CASE WHEN`, `ELSE`
- [02.04 · Замена значений с помощью COALESCE и NULLIF](module-02/lesson-04-conditional/lecture/02-coalesce.md) — `COALESCE`, `NULLIF`
- [02.04 · Минимум, максимум и число заполненных полей](module-02/lesson-04-conditional/lecture/03-extrema.md) — `LEAST`, `GREATEST`
- [02.05 · Часовые пояса и оператор AT TIME ZONE](module-02/lesson-05-time/lecture/01-instant.md) — `timestamp`, `timestamptz`, `AT TIME ZONE`
- [02.05 · Местные сутки и перевод часов](module-02/lesson-05-time/lecture/02-boundaries.md) — `DST`, `TimeZone`
- [02.05 · Календарные вычисления и длительность интервалов](module-02/lesson-05-time/lecture/03-arithmetic.md) — `interval`, `age`, `date_trunc`, `date_bin`, `make_date`, `make_interval`, `make_timestamp`, `make_timestamptz`, `date_part`, `to_date`, `to_timestamp`
- [02.05 · Последовательности дат и функции текущего времени](module-02/lesson-05-time/lecture/04-series.md) — `generate_series`, `now`, `current_date`, `current_timestamp`, `clock_timestamp`
- [02.06 · Типы диапазонов и запись границ](module-02/lesson-06-ranges/lecture/01-construction.md) — `daterange`, `tstzrange`, `int4range`
- [02.06 · Пустой диапазон, NULL и отсутствие границы](module-02/lesson-06-ranges/lecture/02-missing.md) — `isempty`, `lower_inf`, `upper_inf`
- [02.06 · Пересечение, объединение и разность диапазонов](module-02/lesson-06-ranges/lecture/03-algebra.md) — `@>`, `&&`, `multirange`, `range_merge`, `range_agg`, `range_intersect_agg`
- [02.07 · Извлечение значений из json и jsonb](module-02/lesson-07-json/lecture/01-representation.md) — `json`, `jsonb`, `->`, `->>`, `json_typeof`, `jsonb_typeof`
- [02.07 · Поиск ключей, проверка включения и создание объектов](module-02/lesson-07-json/lecture/02-containment.md) — `@>`, `?`, `jsonb_build_object`, `to_json`, `to_jsonb`, `jsonb_set`
- [02.07 · Поиск по пути SQL/JSON и вывод совпадений](module-02/lesson-07-json/lecture/03-path.md) — `jsonb_object_keys`, `jsonb_each_text`, `JSONPath`, `jsonb_path_exists`, `jsonb_path_match`, `jsonb_path_query`, `jsonb_path_query_first`
- [02.08 · Индексы, размеры и срезы массивов](module-02/lesson-08-arrays/lecture/01-shape.md) — `ARRAY`, `cardinality`, `array_length`, `array_append`, `array_remove`, `array_cat`
- [02.08 · Сравнение массивов: ANY, ALL и проверка включения](module-02/lesson-08-arrays/lecture/02-quantifiers.md) — `ANY`, `ALL`, `@>`
- [02.08 · Вывод элементов массива по строкам](module-02/lesson-08-arrays/lecture/03-expansion.md) — `unnest`, `WITH ORDINALITY`, `generate_subscripts`
- [02.09 · Логический тип boolean и перечисления](module-02/lesson-09-specialized/lecture/01-finite.md) — `boolean`, `enum`
- [02.09 · Формат, версия и время в UUID](module-02/lesson-09-specialized/lecture/02-identity.md) — `uuid`
- [02.09 · Адреса узлов и сетей: inet и cidr](module-02/lesson-09-specialized/lecture/03-networks.md) — `inet`, `cidr`, `masklen`
- [02.09 · Байтовые и битовые строки](module-02/lesson-09-specialized/lecture/04-binary.md) — `bytea`, `bit`, `get_bit`

## 03. Соединения таблиц

- [03.01 · Декартово произведение: CROSS JOIN](module-03/lesson-01-join-model/lecture/01-cross.md) — `CROSS JOIN`
- [03.01 · Внутреннее соединение: условия ON и WHERE](module-03/lesson-01-join-model/lecture/02-inner.md) — `INNER JOIN`, `ON`, `WHERE`
- [03.02 · Внешние соединения: как ON и WHERE влияют на результат](module-03/lesson-02-outer-joins/lecture/01-preservation.md) — `LEFT JOIN`, `RIGHT JOIN`
- [03.02 · Поиск строк без совпадений и полное соединение](module-03/lesson-02-outer-joins/lecture/02-absence.md) — `FULL JOIN`, `IS NULL`
- [03.03 · Число строк при соединении по ключу](module-03/lesson-03-cardinality/lecture/01-multiplicity.md) — `1:N`, `N:M`
- [03.03 · Как JOIN влияет на сумму](module-03/lesson-03-cardinality/lecture/02-double-count.md) — `JOIN`, `SUM`
- [03.04 · Соединение по периоду действия](module-03/lesson-04-temporal-join/lecture/01-intervals.md) — `JOIN`, `BETWEEN`
- [03.04 · Выбор последней версии на момент события](module-03/lesson-04-temporal-join/lecture/02-as-of.md) — `valid_from`, `DISTINCT ON`
- [03.05 · Самосоединение: поиск родителя и дочерних категорий](module-03/lesson-05-self-join/lecture/01-hierarchy.md) — `self join`, `parent_id`
- [03.05 · Пары разных строк без повторов](module-03/lesson-05-self-join/lecture/02-pairs.md) — `self join`, `<`
- [03.06 · Общие столбцы в JOIN USING](module-03/lesson-06-join-syntax/lecture/01-using.md) — `JOIN USING`
- [03.06 · Естественное соединение NATURAL JOIN](module-03/lesson-06-join-syntax/lecture/02-natural.md) — `NATURAL JOIN`
- [03.06 · Скобки и область видимости имён в FROM](module-03/lesson-06-join-syntax/lecture/03-scope.md) — `FROM`, `JOIN`, `AS`

## 04. Агрегатные функции и группировка

- [04.01 · Агрегатные функции и NULL](module-04/lesson-01-aggregate-input/lecture/01-null-input.md) — `count`, `sum`, `avg`, `min`, `max`, `bool_and`, `every`, `bool_or`
- [04.01 · Что считает каждый счётчик](module-04/lesson-01-aggregate-input/lecture/01-null-input.md#что-считает-каждый-счётчик) — `count(*)`, `count(x)` и `count(DISTINCT x)` на одном входе.
- [04.01 · Средневзвешенная цена, типы результатов и округление](module-04/lesson-01-aggregate-input/lecture/02-measures.md) — `numeric`, `avg`
- [04.01 · На каком шаге округлять](module-04/lesson-01-aggregate-input/lecture/02-measures.md#на-каком-шаге-округлять) — `sum`, `round`, `double precision`
- [04.02 · Как GROUP BY объединяет строки](module-04/lesson-02-group-by/lecture/01-keys.md) — `GROUP BY`
- [04.02 · Какие столбцы можно вывести после группировки](module-04/lesson-02-group-by/lecture/02-dependencies.md) — `PRIMARY KEY`
- [04.03 · Отбор строк в WHERE и групп в HAVING](module-04/lesson-03-having/lecture/01-population.md) — `WHERE`, `HAVING`
- [04.03 · HAVING без GROUP BY и перенос условий в WHERE](module-04/lesson-03-having/lecture/02-one-group.md) — `HAVING`, `GROUP BY ()`
- [04.04 · DISTINCT в аргументах агрегата](module-04/lesson-04-filter-distinct/lecture/01-within-distinct.md) — `count(DISTINCT)`
- [04.04 · Отбор строк для одного агрегата: FILTER и CASE](module-04/lesson-04-filter-distinct/lecture/02-conditional.md) — `FILTER`, `CASE`
- [04.05 · Наборы группировки: GROUPING SETS, ROLLUP и CUBE](module-04/lesson-05-grouping-sets/lecture/01-levels.md) — `GROUPING SETS`, `ROLLUP`, `CUBE`
- [04.05 · Функция GROUPING: как отличить итог от группы с NULL](module-04/lesson-05-grouping-sets/lecture/02-masks.md) — `GROUPING`
- [04.06 · Порядок элементов в массивах, строках и JSON](module-04/lesson-06-collections/lecture/01-ordered-input.md) — `array_agg`, `string_agg`, `ORDER BY`, `json_agg`, `json_object_agg`, `jsonb_object_agg`, `jsonb_object_agg_unique`
- [04.06 · Пустой массив и массив с неизвестным значением](module-04/lesson-06-collections/lecture/02-empty-list.md) — `jsonb_agg`, `FILTER`
- [04.06 · Объединение и пересечение диапазонов по группам](module-04/lesson-06-collections/lecture/03-coverage.md) — `range_agg`, `range_intersect_agg`, `@>`, `empty`
- [04.07 · Медиана, процентили и мода](module-04/lesson-07-statistics/lecture/01-quantiles.md) — `percentile_cont`, `percentile_disc`, `mode`
- [04.07 · Дисперсия, стандартное отклонение, ковариация и корреляция](module-04/lesson-07-statistics/lecture/02-dispersion.md) — `stddev`, `var_pop`, `var_samp`, `corr`, `covar_pop`, `covar_samp`, `regr_count`

## 05. Подзапросы и операции над множествами

- [05.01 · Число строк и столбцов скалярного подзапроса](module-05/lesson-01-scalar-subqueries/lecture/01-contract.md) — `SELECT`, `21000`
- [05.01 · Корреляция и выбор одной строки](module-05/lesson-01-scalar-subqueries/lecture/02-correlation.md) — `LIMIT`, `ORDER BY`
- [05.02 · Сравнение с некоторыми и со всеми строками](module-05/lesson-02-quantified/lecture/01-three-values.md) — `ANY`, `SOME`, `ALL`
- [05.02 · NULL в NOT IN и сравнение строк по нескольким полям](module-05/lesson-02-quantified/lecture/02-membership.md) — `IN`, `NOT IN`, `ROW`
- [05.03 · Полусоединение и антисоединение](module-05/lesson-03-exists/lecture/01-witnesses.md) — `EXISTS`, `NOT EXISTS`
- [05.03 · Условие «для всех» и пустые группы](module-05/lesson-03-exists/lecture/02-universality.md) — `NOT EXISTS`
- [05.04 · Столбцы производной таблицы и область видимости имён](module-05/lesson-04-derived-tables/lecture/01-namespace.md) — `FROM`, `AS`
- [05.04 · Подсчёт позиций и платежей без повторов](module-05/lesson-04-derived-tables/lecture/02-independent.md) — `JOIN`, `GROUP BY`
- [05.04 · Выбор версии события и порядок элементов массива](module-05/lesson-04-derived-tables/lecture/03-revisions.md) — `DISTINCT ON`, `array_agg`, фильтр до и после выбора версии
- [05.05 · Ссылки в LATERAL и число строк после соединения](module-05/lesson-05-lateral/lecture/01-scope.md) — `LATERAL`, `LEFT JOIN`
- [05.05 · Ограничение числа строк и фильтрация до и после LIMIT](module-05/lesson-05-lateral/lecture/02-selection.md) — `LIMIT`, `FETCH WITH TIES`
- [05.06 · Число повторений строки в UNION, INTERSECT и EXCEPT](module-05/lesson-06-set-operations/lecture/01-counts.md) — `UNION`, `INTERSECT`, `EXCEPT`, `ALL`
- [05.06 · Порядок операций, типы столбцов и сортировка](module-05/lesson-06-set-operations/lecture/02-precedence.md) — `ORDER BY`, `LIMIT`
- [05.07 · Когда IN, EXISTS, JOIN и LATERAL дают одинаковые строки](module-05/lesson-07-equivalence/lecture/01-contracts.md) — `JOIN`, `EXISTS`, `LATERAL`
- [05.07 · Сверка результатов с помощью EXCEPT ALL](module-05/lesson-07-equivalence/lecture/02-verification.md) — `EXCEPT ALL`

## 06. Табличные выражения и рекурсия

- [06.01 · Имена и область видимости CTE](module-06/lesson-01-named-stages/lecture/01-namespace.md) — `WITH`, `CTE`
- [06.01 · Группировка позиций и платежей по заказу](module-06/lesson-01-named-stages/lecture/02-grain.md) — `GROUP BY`
- [06.02 · Встраивание CTE и условия отбора в плане запроса](module-06/lesson-02-materialization/lecture/01-folding.md) — `MATERIALIZED`, `NOT MATERIALIZED`
- [06.02 · Повторные обращения к CTE и изменчивость функций](module-06/lesson-02-materialization/lecture/02-reuse.md) — `CTE Scan`
- [06.03 · Рабочая таблица и завершение рекурсии](module-06/lesson-03-recursion/lecture/01-iteration.md) — `WITH RECURSIVE`, `UNION ALL`
- [06.03 · Обход дерева и поиск достижимых вершин](module-06/lesson-03-recursion/lecture/02-hierarchy.md) — `parent_id`
- [06.04 · Простые пути и обнаружение циклов с CYCLE](module-06/lesson-04-graph-search/lecture/01-visited.md) — `CYCLE`
- [06.04 · Сортировка в глубину и в ширину с SEARCH](module-06/lesson-04-graph-search/lecture/02-presentation.md) — `SEARCH DEPTH FIRST`, `SEARCH BREADTH FIRST`
- [06.05 · Календарь, дата заказа и дата списания](module-06/lesson-05-report-contracts/lecture/01-specification.md) — `WITH`
- [06.05 · Сверка итогов и использование представлений](module-06/lesson-05-report-contracts/lecture/02-reconciliation.md) — `VIEW`

## 07. Оконные функции

- [07.01 · Оконные агрегаты и PARTITION BY](module-07/lesson-01-window-model/lecture/01-partitions.md) — `OVER`, `PARTITION BY`
- [07.01 · Фильтрация до и после оконной функции](module-07/lesson-01-window-model/lecture/02-scope.md) — `WHERE`, `GROUP BY`
- [07.02 · Нумерация строк и ранги при равенстве значений](module-07/lesson-02-ranking/lecture/01-peers.md) — `row_number`, `rank`, `dense_rank`
- [07.02 · Относительный ранг, накопленная доля и разбиение на группы](module-07/lesson-02-ranking/lecture/02-distribution.md) — `ntile`, `percent_rank`, `cume_dist`
- [07.03 · Границы рамки в ROWS, RANGE и GROUPS](module-07/lesson-03-frames/lecture/01-units.md) — `ROWS`, `GROUPS`, `RANGE`
- [07.03 · Когда разные границы дают один ответ](module-07/lesson-03-frames/lecture/01-units.md#когда-разные-границы-дают-один-ответ) — плотные серии и разрывы между группами
- [07.03 · Список с начала истории](module-07/lesson-03-frames/lecture/01-units.md#список-с-начала-истории) — `array_agg` и `OVER`
- [07.03 · Исключение строк из рамки](module-07/lesson-03-frames/lecture/02-exclusions.md) — `EXCLUDE`
- [07.04 · Предыдущая и следующая строки: lag и lead](module-07/lesson-04-navigation/lecture/01-offsets.md) — `lag`, `lead`
- [07.04 · Из версий в периоды действия](module-07/lesson-04-navigation/lecture/01-offsets.md#из-версий-в-периоды-действия) — `lead`, `daterange`, `DISTINCT ON`
- [07.04 · Первая, последняя и n-я строки рамки](module-07/lesson-04-navigation/lecture/02-endpoints.md) — `first_value`, `last_value`, `nth_value`
- [07.05 · Сумма с начала раздела и доля в общей сумме](module-07/lesson-05-rolling-totals/lecture/01-running.md) — `sum OVER`
- [07.05 · Скользящее среднее по записям и календарным дням](module-07/lesson-05-rolling-totals/lecture/02-calendar.md) — `interval`, `RANGE`
- [07.06 · Объявление и копирование окон](module-07/lesson-06-named-windows/lecture/01-definitions.md) — `WINDOW`
- [07.06 · Оконные функции при группировке, устранении повторов и ограничении результата](module-07/lesson-06-named-windows/lecture/02-levels.md) — `DISTINCT`, `LIMIT`
- [07.07 · Выбор одной версии и отбор по рангу](module-07/lesson-07-event-patterns/lecture/01-winners.md) — `top-N`
- [07.07 · Серии последовательных дат](module-07/lesson-07-event-patterns/lecture/02-islands.md) — `gaps and islands`
- [07.07 · Разбиение событий на сессии](module-07/lesson-07-event-patterns/lecture/03-sessions.md) — `lag`

## 08. Изменение данных

- [08.01 · Транзакции и точки сохранения](module-08/lesson-01-insert/lecture/01-scope.md) — `BEGIN`, `SAVEPOINT`, `ROLLBACK`
- [08.01 · Вставка строк и значения по умолчанию](module-08/lesson-01-insert/lecture/02-values.md) — `INSERT`, `DEFAULT`, `IDENTITY`
- [08.01 · Присвоение и явное приведение](module-08/lesson-01-insert/lecture/02-values.md#присвоение-и-явное-приведение) — `varchar(n)`, `numeric(p,s)`, `22001`, `22003`, `42804`
- [08.01 · Вставка результата запроса и генерация идентификаторов](module-08/lesson-01-insert/lecture/03-source.md) — `INSERT SELECT`
- [08.02 · Обновление нескольких столбцов в одной команде](module-08/lesson-02-update/lecture/01-set.md) — `UPDATE SET`
- [08.02 · Выбор строки источника в UPDATE … FROM](module-08/lesson-02-update/lecture/02-source.md) — `UPDATE FROM`
- [08.02 · Изменение поля JSON по пути](module-08/lesson-02-update/lecture/03-json-path.md) — `UPDATE`, `jsonb_set`, `jsonb_set_lax`, `#>`, `IS DISTINCT FROM`
- [08.03 · Удаление строк по условию и внешние ключи](module-08/lesson-03-delete/lecture/01-targets.md) — `DELETE USING`
- [08.03 · Очистка таблиц командой TRUNCATE](module-08/lesson-03-delete/lecture/02-truncate.md) — `TRUNCATE`, `CASCADE`
- [08.04 · Старые и новые значения в RETURNING](module-08/lesson-04-returning/lecture/01-versions.md) — `RETURNING`, `OLD`, `NEW`
- [08.04 · Перенос строк с помощью WITH и RETURNING](module-08/lesson-04-returning/lecture/02-pipeline.md) — `WITH`, `RETURNING`
- [08.05 · Вставка и обновление с ON CONFLICT](module-08/lesson-05-upsert/lecture/01-conflict.md) — `ON CONFLICT`, `EXCLUDED`
- [08.05 · Сопоставление строк и выбор действия в MERGE](module-08/lesson-05-upsert/lecture/02-merge.md) — `MERGE`
- [08.06 · Передача CSV через COPY и psql](module-08/lesson-06-copy/lecture/01-channel.md) — `COPY`, `\copy`, `STDIN`, `STDOUT`
- [08.06 · Ошибки преобразования и ограничения при COPY FROM](module-08/lesson-06-copy/lecture/02-failures.md) — `ON_ERROR`, `REJECT_LIMIT`
- [08.07 · Генерация рядов и распределение значений](module-08/lesson-07-data-generator/lecture/01-series.md) — `generate_series`
- [08.07 · Повторяемость генерации и повторная загрузка](module-08/lesson-07-data-generator/lecture/02-seed.md) — `random`, `setseed`
- [08.07 · Структура и проверка sandbox.events](module-08/lesson-07-data-generator/lecture/03-contract.md) — `ANALYZE`, `sandbox.events`, `workloads_ok`, `full_sample_ok`
- [08.07 · Проверка исходной таблицы](module-08/lesson-07-data-generator/lecture/03-contract.md#проверка-исходной-таблицы) — `primary_key_ok`, `initial_indexes_ok`, `NOT VALID`; [повторяемость загрузки](module-08/lesson-07-data-generator/lecture/03-contract.md#сверка-двух-загрузок)

## 09. Схема базы данных и ограничения

- [09.01 · Типы столбцов и значения по умолчанию](module-09/lesson-01-table-definition/lecture/01-definitions.md) — `CREATE TABLE`, `DEFAULT`
- [09.01 · Ограничения денежной суммы](module-09/lesson-01-table-definition/lecture/01-definitions.md#ограничения-денежной-суммы) — `numeric`, `NaN`, `CHECK`, потеря точности
- [09.01 · Последовательности и столбцы IDENTITY](module-09/lesson-01-table-definition/lecture/02-identity.md) — `IDENTITY`, `serial`
- [09.01 · Вычисляемые столбцы: STORED и VIRTUAL](module-09/lesson-01-table-definition/lecture/03-generated.md) — `GENERATED`, `STORED`, `VIRTUAL`
- [09.02 · Проверка значений одной строки](module-09/lesson-02-constraints/lecture/01-checks.md) — `NOT NULL`, `CHECK`
- [09.02 · Первичный ключ и уникальность при NULL](module-09/lesson-02-constraints/lecture/02-keys.md) — `PRIMARY KEY`, `UNIQUE`, `NULLS NOT DISTINCT`
- [09.03 · Составной внешний ключ и правила MATCH](module-09/lesson-03-foreign-keys/lecture/01-target.md) — `FOREIGN KEY`, `REFERENCES`
- [09.03 · Удаление и изменение родительской строки](module-09/lesson-03-foreign-keys/lecture/02-actions.md) — `ON DELETE`, `ON UPDATE`
- [09.03 · Отложенная проверка внешнего ключа](module-09/lesson-03-foreign-keys/lecture/03-timing.md) — `DEFERRABLE`, `INITIALLY DEFERRED`
- [09.03 · Ссылка на ту же таблицу и циклы](module-09/lesson-03-foreign-keys/lecture/04-parent.md) — самоссылка, достижимость, `WITH RECURSIVE`, `UNION`
- [09.04 · Пересечение диапазонов и ограничение EXCLUDE](module-09/lesson-04-exclusion/lecture/01-invariants.md) — `EXCLUDE`, `GiST`
- [09.04 · Временные ключи WITHOUT OVERLAPS и ссылки PERIOD](module-09/lesson-04-exclusion/lecture/02-temporal.md) — `WITHOUT OVERLAPS`, `PERIOD`
- [09.05 · Добавление столбца и смена значения по умолчанию](module-09/lesson-05-schema-evolution/lecture/01-defaults.md) — `ALTER TABLE`, `DEFAULT`
- [09.05 · Проверка существующих строк: NOT VALID и VALIDATE CONSTRAINT](module-09/lesson-05-schema-evolution/lecture/02-validation.md) — `NOT VALID`, `VALIDATE CONSTRAINT`
- [09.05 · Преобразование данных при смене типа](module-09/lesson-05-schema-evolution/lecture/03-conversion.md) — `ALTER COLUMN … TYPE`, `USING`
- [09.06 · Функциональные зависимости и поиск ключей](module-09/lesson-06-normalization/lecture/01-dependencies.md) — `FD`
- [09.06 · Нормальные формы и декомпозиция без потерь](module-09/lesson-06-normalization/lecture/02-forms.md) — `1NF`, `2NF`, `3NF`, `BCNF`
- [09.06 · Цена продажи, срок действия и время регистрации тарифа](module-09/lesson-06-normalization/lecture/03-history.md) — `unit_price`
- [09.07 · Поиск таблицы по имени и search_path](module-09/lesson-07-schema-views/lecture/01-namespaces.md) — `SCHEMA`, `search_path`
- [09.07 · Запись через представление и CHECK OPTION](module-09/lesson-07-schema-views/lecture/02-views.md) — `VIEW`, `CHECK OPTION`
- [09.07 · Обновление материализованного представления](module-09/lesson-07-schema-views/lecture/03-snapshots.md) — `MATERIALIZED VIEW`, `REFRESH`
- [09.08 · Ограничения домена и приведение типа](module-09/lesson-08-custom-types/lecture/01-domains.md) — `DOMAIN`
- [09.08 · Составные значения и проверка NULL](module-09/lesson-08-custom-types/lecture/02-records.md) — `ROW`, `composite`
- [09.08 · Порядок и изменение значений ENUM](module-09/lesson-08-custom-types/lecture/03-enumeration.md) — `enum`

## 10. Транзакции и конкурентный доступ

- [10.01 · Автофиксация и границы транзакции](module-10/lesson-01-boundaries/lecture/01-boundary.md) — `BEGIN`, `COMMIT`, `ROLLBACK`
- [10.01 · Точки сохранения и восстановление после ошибки](module-10/lesson-01-boundaries/lecture/02-recovery.md) — `SAVEPOINT`, `ROLLBACK TO`
- [10.02 · Свойства транзакций и версии строк](module-10/lesson-02-mvcc/lecture/01-versions.md) — `ACID`, `MVCC`, `xmin`, `xmax`
- [10.02 · Снимок данных в `REPEATABLE READ`](module-10/lesson-02-mvcc/lecture/02-snapshot.md) — `snapshot`
- [10.03 · Уровни изоляции и повторное чтение](module-10/lesson-03-isolation/lecture/01-snapshots.md) — `READ UNCOMMITTED`, `READ COMMITTED`, `REPEATABLE READ`
- [10.03 · Перекос записи и потерянное обновление](module-10/lesson-03-isolation/lecture/02-decisions.md) — `SERIALIZABLE`, `SSI`, `40001`
- [10.03 · Проверка версии и конфликт вставок после ожидания](module-10/lesson-03-isolation/lecture/03-recheck.md) — проверка версии, история, `ON CONFLICT`, `MERGE`, `23505`
- [10.04 · Совместимость блокировок строк и таблиц](module-10/lesson-04-locking/lecture/01-conflicts.md) — `FOR UPDATE`, `FOR SHARE`, `LOCK`
- [10.04 · Выбор заданий и срок аренды](module-10/lesson-04-locking/lecture/02-work.md) — `NOWAIT`, `SKIP LOCKED`
- [10.04 · Ожидания при проверке ограничений](module-10/lesson-04-locking/lecture/03-constraints.md) — `FOREIGN KEY`, `EXCLUDE`, `23503`, `23P01`
- [10.05 · Граф ожиданий и взаимоблокировка](module-10/lesson-05-deadlocks/lecture/01-cycle.md) — `deadlock`, `40P01`
- [10.05 · Тайм-ауты и повтор транзакции](module-10/lesson-05-deadlocks/lecture/02-limits.md) — `lock_timeout`, `statement_timeout`
- [10.06 · Состояние сеанса и длительность транзакции](module-10/lesson-06-observation/lecture/01-activity.md) — `pg_stat_activity`
- [10.06 · Диагностика цепочки ожиданий](module-10/lesson-06-observation/lecture/02-waits.md) — `pg_locks`, `pg_blocking_pids`
- [10.07 · Рекомендательные блокировки](module-10/lesson-07-coordination/lecture/01-advisory.md) — `advisory lock`
- [10.07 · Подписка и доставка уведомлений](module-10/lesson-07-coordination/lecture/02-notify.md) — `LISTEN`, `NOTIFY`
- [10.07 · Учёт повторно доставленных событий](module-10/lesson-07-coordination/lecture/03-delivery.md) — `outbox`

## 11. Хранение данных и индексы

- [11.01 · Страница таблицы и адрес версии строки](module-11/lesson-01-heap-pages/lecture/01-heap.md) — `heap`, `ctid`
- [11.01 · Хранение больших значений и размер таблицы](module-11/lesson-01-heap-pages/lecture/02-toast.md) — `TOAST`
- [11.01 · Обновления HOT и карта видимости](module-11/lesson-01-heap-pages/lecture/03-hot.md) — `HOT`, `visibility map`
- [11.02 · Поиск по диапазону и порядок ключей B-tree](module-11/lesson-02-btree-order/lecture/01-tree.md) — `B-tree`, `ASC`, `DESC`
- [11.02 · Покрывающий индекс и проверка видимости](module-11/lesson-02-btree-order/lecture/02-covering.md) — `INCLUDE`, `Index Only Scan`
- [11.03 · Составной ключ B-tree и повторные поиски](module-11/lesson-03-index-keys/lecture/01-prefix.md) — `skip scan`
- [11.03 · Поиск последней строки для каждого ключа](module-11/lesson-03-index-keys/lecture/01-prefix.md#поиск-последней-строки-для-каждого-ключа) — `LATERAL`, `ORDER BY`, `LIMIT`, `INCLUDE`
- [11.03 · Частичный индекс и условие запроса](module-11/lesson-03-index-keys/lecture/02-predicate.md) — `partial index`
- [11.03 · Индекс по выражению](module-11/lesson-03-index-keys/lecture/03-expression.md) — `expression index`, `lower`
- [11.04 · Индекс GIN для массивов и JSONB](module-11/lesson-04-access-methods/lecture/01-inverted.md) — `GIN`, `jsonb`
- [11.04 · GiST, SP-GiST и поиск ближайших точек](module-11/lesson-04-access-methods/lecture/02-space.md) — `GiST`, `SP-GiST`
- [11.04 · Сводки BRIN и физический порядок строк](module-11/lesson-04-access-methods/lecture/03-summaries.md) — `BRIN`, `hash`
- [11.05 · Лексемы документа и условия поиска](module-11/lesson-05-full-text/lecture/01-lexemes.md) — `tsvector`, `tsquery`
- [11.05 · Веса полей, границы фразы и ранжирование](module-11/lesson-05-full-text/lecture/02-ranking.md) — `ts_rank`, `websearch_to_tsquery`
- [11.05 · Индексы для полнотекстового и триграммного поиска](module-11/lesson-05-full-text/lecture/03-search-index.md) — `GIN`, `pg_trgm`
- [11.06 · Статистика использования, зависимости и размер индекса](module-11/lesson-06-index-lifecycle/lecture/01-counters.md) — `pg_stat_user_indexes`, `pg_total_relation_size`, `pg_table_size`, `pg_indexes_size`, `pg_size_pretty`
- [11.06 · Конкурентное построение индекса и восстановление после ошибки](module-11/lesson-06-index-lifecycle/lecture/02-concurrent.md) — `CREATE INDEX CONCURRENTLY`

## 12. Планы выполнения и оптимизация

- [12.01 · Стартовая и полная стоимость](module-12/lesson-01-estimates/lecture/01-cost.md) — `cost`, `rows`, `width`
- [12.01 · Статистика столбцов и селективность условий](module-12/lesson-01-estimates/lecture/02-stats.md) — `pg_stats`, `pg_class`
- [12.02 · Дерево плана и повторные выполнения узлов](module-12/lesson-02-explain/lecture/01-tree.md) — `EXPLAIN ANALYZE`, `loops`
- [12.02 · Буферы и время выполнения](module-12/lesson-02-explain/lecture/02-measurements.md) — `BUFFERS`, `TIMING`, `SERIALIZE`
- [12.03 · Сканирование таблицы и фильтрация строк](module-12/lesson-03-operators/lecture/01-scans.md) — `Seq Scan`, `Bitmap Heap Scan`
- [12.03 · Алгоритмы соединения таблиц](module-12/lesson-03-operators/lecture/02-joins.md) — `Nested Loop`, `Hash Join`, `Merge Join`, `Memoize`, [параметр `LATERAL`](module-12/lesson-03-operators/lecture/02-joins.md#параметр-внутреннего-поиска)
- [12.03 · Сортировка, группировка и окна](module-12/lesson-03-operators/lecture/03-order.md) — `Sort`, `HashAggregate`, `GroupAggregate`, `MixedAggregate`, `HAVING`, `WindowAgg`
- [12.03 · Как планировщик выбирает порядок соединений](module-12/lesson-03-operators/lecture/04-join-order.md) — `join_collapse_limit`, `from_collapse_limit`
- [12.03 · Подзапрос в дереве выполнения](module-12/lesson-03-operators/lecture/05-subplans.md) — `InitPlan`, `SubPlan`, `hashed SubPlan`, `Semi Join`, `Anti Join`
- [12.03 · Удаление повторов, операции над множествами и рекурсия](module-12/lesson-03-operators/lecture/06-set-plans.md) — `Unique`, `Append`, `HashSetOp`, `Recursive Union`, `WorkTable Scan`
- [12.04 · Когда разбиение условия меняет ответ](module-12/lesson-04-rewrites/lecture/01-equivalence.md) — `OR`, `UNION ALL`
- [12.04 · Индексный поиск и параметры запроса](module-12/lesson-04-rewrites/lecture/02-access.md) — `PREPARE`, `GENERIC_PLAN`
- [12.05 · Зависимые условия в одной таблице](module-12/lesson-05-tuning/lecture/01-multivariate.md) — `CREATE STATISTICS`
- [12.05 · Память сортировки и хеширования](module-12/lesson-05-tuning/lecture/02-memory.md) — `work_mem`
- [12.05 · Параллельное выполнение и JIT](module-12/lesson-05-tuning/lecture/03-parallel.md) — `Gather`, `JIT`
- [12.06 · Порядок измерений и сравнение времени](module-12/lesson-06-benchmark/lecture/01-protocol.md) — `EXPLAIN`
- [12.06 · Расчёт комиссий подзапросом и группировкой](module-12/lesson-06-benchmark/lecture/02-case.md) — `A/B`
- [12.06 · Статистика запросов за интервал](module-12/lesson-06-benchmark/lecture/03-workload.md) — `pg_stat_statements`, `auto_explain`

## 13. Серверное программирование

- [13.01 · Сигнатура функции и возвращаемое значение](module-13/lesson-01-sql-functions/lecture/01-signature.md) — `CREATE FUNCTION`, `LANGUAGE SQL`
- [13.01 · Функции, возвращающие набор строк](module-13/lesson-01-sql-functions/lecture/02-sets.md) — `RETURNS TABLE`, `SETOF`
- [13.02 · Категории изменчивости и видимость данных](module-13/lesson-02-attributes/lecture/01-volatility.md) — `IMMUTABLE`, `STABLE`, `VOLATILE`
- [13.02 · Обработка NULL и параллельное выполнение](module-13/lesson-02-attributes/lecture/02-safety.md) — `STRICT`, `PARALLEL SAFE`
- [13.03 · Блоки PL/pgSQL и присваивание результатов запроса](module-13/lesson-03-plpgsql/lecture/01-blocks.md) — `PL/pgSQL`, `DECLARE`, `INTO`
- [13.03 · Условия, циклы и возврат нескольких строк](module-13/lesson-03-plpgsql/lecture/02-control.md) — `IF`, `LOOP`, `RETURN QUERY`
- [13.03 · Обработка исключений и откат изменений блока](module-13/lesson-03-plpgsql/lecture/03-errors.md) — `RAISE`, `EXCEPTION`, `GET STACKED DIAGNOSTICS`
- [13.04 · Создание процедуры и вызов через CALL](module-13/lesson-04-procedures/lecture/01-call.md) — `CREATE PROCEDURE`, `CALL`
- [13.04 · Завершение транзакции внутри процедуры](module-13/lesson-04-procedures/lecture/02-boundaries.md) — `COMMIT`, `ROLLBACK`
- [13.05 · События, время и уровень срабатывания триггера](module-13/lesson-05-triggers/lecture/01-events.md) — `CREATE TRIGGER`, `BEFORE`, `AFTER`, `INSTEAD OF`
- [13.05 · Запись старой и новой цены в журнал](module-13/lesson-05-triggers/lecture/02-history.md) — `OLD`, `NEW`
- [13.05 · Проверка иерархии на циклы после обновления](module-13/lesson-05-triggers/lecture/03-forest.md) — `AFTER STATEMENT`, `SERIALIZABLE`, `40001`, `23514`
- [13.05 · Запись событий и отправка уведомлений из триггера](module-13/lesson-05-triggers/lecture/04-signal.md) — `PERFORM pg_notify`, `LISTEN`, `UNLISTEN`, фиксация и повторное чтение
- [13.06 · Перемещение курсора и срок его действия](module-13/lesson-06-cursors/lecture/01-portal.md) — `CURSOR`, `FETCH`, `MOVE`
- [13.06 · Курсоры и циклы по строкам в PL/pgSQL](module-13/lesson-06-cursors/lecture/02-loops.md) — `FOR`, `refcursor`
- [13.07 · Значения и идентификаторы в динамическом SQL](module-13/lesson-07-safe-functions/lecture/01-names.md) — `EXECUTE`, `format`, `USING`
- [13.07 · Права вызывающего и владельца функции](module-13/lesson-07-safe-functions/lecture/02-authority.md) — `SECURITY DEFINER`, `search_path`

## 14. Администрирование и безопасность

- [14.01 · Роли, членство и наследование прав](module-14/lesson-01-roles/lecture/01-membership.md) — `ROLE`, `INHERIT`, `SET ROLE`
- [14.01 · Права на схемы, таблицы и столбцы](module-14/lesson-01-roles/lecture/02-object-rights.md) — `GRANT`, `REVOKE`, `ALTER DEFAULT PRIVILEGES`
- [14.02 · Выбор транспорта и правила pg_hba.conf](module-14/lesson-02-connections/lecture/01-routing.md) — `pg_hba.conf`, `SCRAM`
- [14.02 · Проверка сертификата и размер пула соединений](module-14/lesson-02-connections/lecture/02-client.md) — `TLS`, `sslmode`, `pg_service`
- [14.02 · Проверка TLS в pg_stat_ssl](module-14/lesson-02-connections/lecture/03-transport.md) — `pg_stat_ssl`, `pg_stat_gssapi`, PID и видимость соединения
- [14.03 · Политики защиты строк: USING и WITH CHECK](module-14/lesson-03-row-security/lecture/01-policies.md) — `RLS`, `CREATE POLICY`, `WITH CHECK`
- [14.03 · Проверка RLS для владельца и пользователя](module-14/lesson-03-row-security/lecture/02-owner.md) — `FORCE ROW LEVEL SECURITY`, `BYPASSRLS`
- [14.04 · Источники параметров и применение изменений](module-14/lesson-04-configuration/lecture/01-source.md) — `pg_settings`, `reload`, `current_setting`, `pg_size_bytes`
- [14.04 · Расход памяти и запись изменённых страниц](module-14/lesson-04-configuration/lecture/02-budget.md) — `shared_buffers`, `work_mem`
- [14.05 · Удаление старых версий и размер таблицы](module-14/lesson-05-vacuum/lecture/01-space.md) — `VACUUM`, `VACUUM FULL`
- [14.05 · Пороги запуска автоочистки](module-14/lesson-05-vacuum/lecture/02-thresholds.md) — `autovacuum`
- [14.05 · Заморозка и возраст XID и MultiXact](module-14/lesson-05-vacuum/lecture/03-freeze.md) — `freeze`, `wraparound`
- [14.06 · Когда срабатывает автоматический анализ](module-14/lesson-06-statistics/lecture/01-schedule.md) — `ANALYZE`
- [14.06 · Распределение значений в pg_stats и точность оценок](module-14/lesson-06-statistics/lecture/02-sample.md) — `pg_stats`, `statistics_target`
- [14.07 · Состояние сеанса и ожидания блокировок](module-14/lesson-07-observability/lecture/01-now.md) — `pg_stat_activity`, `pg_locks`
- [14.07 · Сравнение снимков накопительной статистики](module-14/lesson-07-observability/lecture/02-counters.md) — `pg_stat_statements`
- [14.07 · Журналирование длительности и сбор планов](module-14/lesson-07-observability/lecture/03-evidence.md) — `auto_explain`

## 15. Эксплуатация и итоговая работа

- [15.01 · Порядок записи WAL и страниц данных](module-15/lesson-01-wal-durability/lecture/01-ordering.md) — `WAL`, `LSN`, `fsync`
- [15.01 · Что подтверждает успешный COMMIT](module-15/lesson-01-wal-durability/lecture/02-guarantees.md) — `synchronous_commit`
- [15.01 · Рубеж локальной фиксации](module-15/lesson-01-wal-durability/lecture/02-guarantees.md#рубеж-локальной-фиксации) — `pg_current_wal_flush_lsn()`, контрольный маркер
- [15.01 · Контрольные точки и объём WAL](module-15/lesson-01-wal-durability/lecture/03-checkpoints.md) — `checkpoint`
- [15.02 · Логическая копия базы и зависимости объектов](module-15/lesson-02-backups/lecture/01-logical.md) — `pg_dump`, `pg_restore`
- [15.02 · Состояние последовательности после переноса](module-15/lesson-02-backups/lecture/01-logical.md#состояние-последовательности-после-переноса) — `pg_get_serial_sequence`, `pg_sequences`, `last_value`, `is_called`, `CACHE`
- [15.02 · Физическая копия и непрерывное архивирование WAL](module-15/lesson-02-backups/lecture/02-physical.md) — `pg_basebackup`, `pg_verifybackup`
- [15.02 · Восстановление на момент времени и проверка данных](module-15/lesson-02-backups/lecture/03-recovery.md) — `PITR`, `restore_command`
- [15.02 · Остановка по времени фиксации](module-15/lesson-02-backups/lecture/03-recovery.md#остановка-по-времени-фиксации) — `track_commit_timestamp`, `pg_xact_commit_timestamp()`, `recovery_target_time`, `recovery_target_inclusive`, `recovery_target_action`, сверка прав через `SET ROLE`
- [15.03 · Потоковая репликация и видимость изменений](module-15/lesson-03-replication/lecture/01-streaming.md) — `streaming replication`
- [15.03 · Пауза применения](module-15/lesson-03-replication/lecture/01-streaming.md#пауза-применения) — `pg_wal_replay_pause()`, `pg_get_wal_replay_pause_state()`, `pg_last_wal_receive_lsn()`, `pg_last_wal_replay_lsn()`, `pg_wal_replay_resume()`
- [15.03 · Слоты репликации и конфликты при чтении на резерве](module-15/lesson-03-replication/lecture/02-retention.md) — `replication slot`
- [15.03 · Публикации и подписки при логической репликации](module-15/lesson-03-replication/lecture/03-logical.md) — `PUBLICATION`, `SUBSCRIPTION`
- [15.04 · Выбор ведущего при разделении сети](module-15/lesson-04-high-availability/lecture/01-authority.md) — `Patroni`, `fencing`
- [15.04 · Повышение резервного сервера и возврат прежнего узла](module-15/lesson-04-high-availability/lecture/02-switch.md) — `failover`, `switchover`
- [15.04 · Два запрета на повышение](module-15/lesson-04-high-availability/lecture/02-switch.md#два-запрета-на-повышение) — `pg_control_checkpoint()`, `pg_ctl promote`, общая история WAL
- [15.04 · Маршрутизация клиентов и режимы пула соединений](module-15/lesson-04-high-availability/lecture/03-pool.md) — `PgBouncer`
- [15.05 · Как PostgreSQL выбирает секцию для строки](module-15/lesson-05-partitioning/lecture/01-routing.md) — `PARTITION BY`, `RANGE`, `LIST`, `HASH`
- [15.05 · Исключение секций и выбор плана чтения](module-15/lesson-05-partitioning/lecture/02-pruning.md) — `partition pruning`
- [15.05 · Присоединение, отделение и перенос данных](module-15/lesson-05-partitioning/lecture/03-lifecycle.md) — `ATTACH PARTITION`, `DETACH PARTITION`
- [15.06 · Доступные и установленные расширения](module-15/lesson-06-extensions/lecture/01-lifecycle.md) — `CREATE EXTENSION`, `trusted`, `btree_gist`, `pg_trgm`
- [15.06 · Выполнение запросов через postgres_fdw](module-15/lesson-06-extensions/lecture/02-foreign.md) — `postgres_fdw`
- [15.06 · Пространственный поиск и хранение временных рядов](module-15/lesson-06-extensions/lecture/03-specialized.md) — `PostGIS`, `TimescaleDB`
- [15.07 · Основные и исправительные выпуски](module-15/lesson-07-upgrades/lecture/01-versions.md) — `minor`, `major`
- [15.07 · Способы перехода на новую основную версию](module-15/lesson-07-upgrades/lecture/02-paths.md) — `pg_upgrade`
- [15.07 · Приёмка логического переноса](module-15/lesson-07-upgrades/lecture/02-paths.md#приёмка-логического-переноса) — `pg_dump -Fc`, `pg_restore --single-transaction`, `default_transaction_read_only`
- [15.07 · Проверка данных, клиентов и планов запросов](module-15/lesson-07-upgrades/lecture/03-validate.md) — `vacuumdb`
- [15.07 · Договор между типом и клиентом](module-15/lesson-07-upgrades/lecture/03-validate.md#договор-между-типом-и-клиентом) — `pg_attribute`, `pg_enum`, `format_type`, `RowDescription`, `PQftype`, `PQfmod`
- [15.08 · Правила расчёта и проверки финансового отчёта](module-15/lesson-08-capstone/lecture/01-policy.md) — `academy`
- [15.08 · Проверка ключей и повторов на отдельных данных](module-15/lesson-08-capstone/lecture/02-evidence.md) — `SQL`
- [15.08 · Версии исходных данных и повторная публикация](module-15/lesson-08-capstone/lecture/03-delivery.md) — `RPO`, `RTO`
- [15.08 · Проверка сумм, отчётных месяцев и валют](module-15/lesson-08-capstone/lecture/04-controls.md) — компенсирующие ошибки, равенство по ключам, изоляция валют, месяц UTC
- [15.08 · Приёмка отчёта и разбор сбоев](module-15/lesson-08-capstone/lecture/05-acceptance.md) — повтор, получатель, отзыв, `recovery_target_inclusive`, защита проекта
