# 09. Схема и проектирование

[К карточкам](README.md) · [Модуль](../module-09/README.md)

## Урок 01

- [Типы столбцов и значения по умолчанию](../module-09/lesson-01-table-definition/lecture/01-definitions.md) — при вставке без обычного столбца или с `DEFAULT` сервер подставляет значение по умолчанию. Явный `NULL` сохраняет своё значение.
- [Граница суммы](../module-09/lesson-01-table-definition/lecture/01-definitions.md#ограничения-денежной-суммы) — `CHECK` видит округлённое значение; `NaN` удовлетворяет `>= 0`, но не `<= 99.99`.
- [Последовательности и столбцы IDENTITY](../module-09/lesson-01-table-definition/lecture/02-identity.md) — `IDENTITY` подразумевает `NOT NULL`, уникальность задаётся отдельно. Откат вставки не отменяет `nextval`.
- [Вычисляемые столбцы: STORED и VIRTUAL](../module-09/lesson-01-table-definition/lecture/03-generated.md) — в PostgreSQL 18 по умолчанию действует `VIRTUAL` (при чтении); `STORED` сохраняет значение при записи.

## Урок 02

- [Проверка значений одной строки](../module-09/lesson-02-constraints/lecture/01-checks.md) — `CHECK` запрещает `FALSE`, `WHERE` оставляет только `TRUE`. Коды: `23514` — `CHECK`, `23502` — `NOT NULL`.
- [Первичный ключ и уникальность при NULL](../module-09/lesson-02-constraints/lecture/02-keys.md) — `PRIMARY KEY` требует уникальности и `NOT NULL`; `UNIQUE NULLS NOT DISTINCT` считает два `NULL` совпадением в данной позиции. Повтор ключа — `23505`.

## Урок 03

- [Составной внешний ключ и правила MATCH](../module-09/lesson-03-foreign-keys/lecture/01-target.md) — для обычной ссылки нужна уникальность родительских столбцов без возможности отсрочки. `MATCH SIMPLE` пропускает поиск при любом `NULL`; `MATCH FULL` допускает только полностью пустую или заполненную ссылку.
- [Удаление и изменение родительской строки](../module-09/lesson-03-foreign-keys/lecture/02-actions.md) — `NO ACTION` допускает отсрочку проверки у `DEFERRABLE`; `RESTRICT` сразу запрещает удаление при наличии ссылок; `CASCADE` удаляет или изменяет зависимые строки.
- [Отложенная проверка внешнего ключа](../module-09/lesson-03-foreign-keys/lecture/03-timing.md) — `SET CONSTRAINTS … IMMEDIATE` проверяет и предыдущие изменения. Действия `CASCADE` не откладываются.
- [Ссылка на ту же таблицу и циклы](../module-09/lesson-03-foreign-keys/lecture/04-parent.md) — внешний ключ требует существования родителя, `CHECK (parent_id <> id)` запрещает лишь прямую ссылку на себя. [Запрет циклов при записи](../module-13/lesson-05-triggers/lecture/03-forest.md).

## Урок 04

- [Пересечение диапазонов и ограничение EXCLUDE](../module-09/lesson-04-exclusion/lecture/01-invariants.md) — `EXCLUDE` запрещает пару при истинности всех сравнений. `&&` означает пересечение, `-|-` — смежность; для пустого диапазона оба ложны.
- [Временные ключи WITHOUT OVERLAPS и ссылки PERIOD](../module-09/lesson-04-exclusion/lecture/02-temporal.md) — в PostgreSQL 18 `WITHOUT OVERLAPS` запрещает пустые периоды и пересечения при равенстве остальных частей ключа; `PERIOD` требует полного покрытия.

## Урок 05

- [Добавление столбца и смена значения по умолчанию](../module-09/lesson-05-schema-evolution/lecture/01-defaults.md) — для обычного столбца `ADD COLUMN … DEFAULT` с выражением без `VOLATILE` обычно не требует перезаписи. `SET DEFAULT` не меняет записанные значения.
- [Проверка существующих строк: NOT VALID и VALIDATE CONSTRAINT](../module-09/lesson-05-schema-evolution/lecture/02-validation.md) — `VALIDATE CONSTRAINT` после `NOT VALID` требует `SHARE UPDATE EXCLUSIVE`, для внешнего ключа ещё и `ROW SHARE` на родительской таблице.
- [Преобразование данных при смене типа](../module-09/lesson-05-schema-evolution/lecture/03-conversion.md) — `ALTER COLUMN … TYPE … USING` преобразует данные столбца; старое выражение по умолчанию через `USING` не проходит.

## Урок 06

- [Функциональные зависимости и поиск ключей](../module-09/lesson-06-normalization/lecture/01-dependencies.md) — `X → Y`: во всех допустимых состояниях равные `X` дают равные `Y`. Кандидатный ключ — минимальный по включению суперключ.
- [Нормальные формы и декомпозиция без потерь](../module-09/lesson-06-normalization/lecture/02-forms.md) — 3НФ: для нетривиальной `X → A` либо `X` — суперключ, либо `A` входит в кандидатный ключ. НФБК требует суперключа слева.
- [Цена продажи, срок действия и время регистрации тарифа](../module-09/lesson-06-normalization/lecture/03-history.md) — дата действия определяет применимость тарифа, дата регистрации — доступность редакции на тот момент. Ни одна из них не задаёт фактическую цену продажи.

## Урок 07

- [Поиск таблицы по имени и search_path](../module-09/lesson-07-schema-views/lecture/01-namespaces.md) — `SHOW search_path` показывает настройку, `current_schemas(true)` — действующий путь с неявными схемами. В доверенном коде исключи схемы, доступные посторонним для создания объектов.
- [Запись через представление и CHECK OPTION](../module-09/lesson-07-schema-views/lecture/02-views.md) — у автоматически обновляемого представления `WITH CHECK OPTION` по умолчанию действует как `CASCADED` и проверяет также нижние фильтры.
- [Обновление материализованного представления](../module-09/lesson-07-schema-views/lecture/03-snapshots.md) — для `REFRESH … CONCURRENTLY` нужны заполненное представление и полный уникальный индекс по столбцам. Два обновления одного представления одновременно не выполняются.

## Урок 08

- [Ограничения домена и приведение типа](../module-09/lesson-08-custom-types/lecture/01-domains.md) — проверка выполняется при приведении к домену; обязательность задай через `NOT NULL` столбца.
- [Составные значения и проверка NULL](../module-09/lesson-08-custom-types/lecture/02-records.md) — `(выражение).поле` извлекает поле; `IS DISTINCT FROM NULL` проверяет наличие составного значения. Правила таблицы не переносятся на отдельное значение её типа.
- [Порядок и изменение значений ENUM](../module-09/lesson-08-custom-types/lecture/03-enumeration.md) — порядок `enum` задан объявлением. Для ранее существовавшего типа новую метку после `ADD VALUE` внутри транзакции можно использовать после фиксации.
