# 08. Изменение данных

[К карточкам](README.md) · [Модуль](../module-08/README.md)

## Урок 01

- [Транзакции](../module-08/lesson-01-insert/lecture/01-scope.md). По умолчанию `psql` фиксирует успешные отдельные команды вне блока. В блоке после ошибки запиши первый `SQLSTATE` и выполни `ROLLBACK` или `ROLLBACK TO` заранее созданной точки.
- [Значения по умолчанию](../module-08/lesson-01-insert/lecture/02-values.md). Пропуск столбца и `DEFAULT` запрашивают умолчание. Явный `NULL` нарушает `NOT NULL` (`23502`).
- [Присваивание](../module-08/lesson-01-insert/lecture/02-values.md#присвоение-и-явное-приведение). В `varchar(n)` за пределами `n` символов допустимы только обычные пробелы, иначе `22001`. Явное приведение усекает и значащие символы. Переполнение `numeric` после округления даёт `22003`, несовместимый тип выражения — `42804`.
- [Идентификаторы](../module-08/lesson-01-insert/lecture/03-source.md). `OVERRIDING USER VALUE` заменяет переданный номер автоматически сгенерированным. `OVERRIDING SYSTEM VALUE` позволяет записать явный номер при `ALWAYS` без продвижения последовательности.

## Урок 02

- [Присваивания в SET](../module-08/lesson-02-update/lecture/01-set.md). Слева укажи имя столбца без имени таблицы. Справа доступны прежние значения всех столбцов строки.
- [Совпадения в UPDATE … FROM](../module-08/lesson-02-update/lecture/02-source.md). Ноль совпадений оставляет строку без изменений. Из нескольких совпадений PostgreSQL использует одно без гарантии выбора.
- [Изменение JSON](../module-08/lesson-02-update/lecture/03-json-path.md). Если новое значение равно SQL-`NULL`, `jsonb_set_lax` по умолчанию применяет `use_json_null`. Другие варианты: `delete_key`, `return_target`, `raise_exception`. [Запись пути](module-02.md#урок-07).

## Урок 03

- [Удаление через USING](../module-08/lesson-03-delete/lecture/01-targets.md). Одного совпадения достаточно для удаления. Повторы не увеличивают счётчик `DELETE`, каскадные удаления в него не входят.
- [Очистка таблиц](../module-08/lesson-03-delete/lecture/02-truncate.md). `TRUNCATE` требует `ACCESS EXCLUSIVE` и не допускает `WHERE`. По умолчанию действуют `CONTINUE IDENTITY` и `RESTRICT`.

## Урок 04

- [Версии строки](../module-08/lesson-04-returning/lecture/01-versions.md). В PostgreSQL 18 `RETURNING old.x, new.x` возвращает прежнее и новое значения. При обычной вставке `old.x` равен `NULL`, при удалении `new.x` равен `NULL`.
- [Изменения в WITH](../module-08/lesson-04-returning/lecture/02-pipeline.md). Изменяющий CTE выполняется один раз и целиком. Остальные части команды видят общий снимок таблиц и получают изменённые строки через `RETURNING`.

## Урок 05

- [Конфликт при вставке](../module-08/lesson-05-upsert/lecture/01-conflict.md). Для `DO UPDATE` укажи ключ или ограничение уникальности с немедленной проверкой. `excluded` обозначает предложенную строку, псевдоним таблицы — сохранённую.
- [Ветви MERGE](../module-08/lesson-05-upsert/lecture/02-merge.md). `ON` определяет совпадения. Для каждой строки выполняется первая подходящая ветвь `WHEN`. В `RETURNING` функция `merge_action()` сообщает вид действия.

## Урок 06

- [Передача данных](../module-08/lesson-06-copy/lecture/01-channel.md). `COPY … FROM STDIN` читает данные по соединению. Путь в `COPY` относится к серверу, в `\copy` — к клиенту `psql`.
- [Отказы при импорте](../module-08/lesson-06-copy/lecture/02-failures.md). В `COPY FROM` для `text` и `csv` режим `ON_ERROR ignore` пропускает ошибки преобразования. Превышение положительного `REJECT_LIMIT` или нарушение ограничения прерывает команду.

## Урок 07

- [Целочисленные ряды](../module-08/lesson-07-data-generator/lecture/01-series.md). `generate_series` включает конечную границу, если она достижима. Шаг 0 вызывает ошибку, неверное направление или аргумент `NULL` дают пустой ряд.
- [Начальное состояние генератора](../module-08/lesson-07-data-generator/lecture/02-seed.md). `setseed(x)` принимает `−1 ≤ x ≤ 1`. Повтор последовательности не гарантирует привязки чисел к тем же ключам.
- [Структура до загрузки](../module-08/lesson-07-data-generator/lecture/03-contract.md#проверка-исходной-таблицы). Нужны пять `true`: `relation_ok`, `columns_ok`, `nullability_ok`, `primary_key_ok`, `initial_indexes_ok`.
- [Проверка событий](../module-08/lesson-07-data-generator/lecture/03-contract.md). При 2 000 строках `workloads_ok IS NULL`, `full_sample_ok = false`. При 200 000 для `full_sample_ok = true` нужны семь базовых проверок и [шесть минимумов](../module-08/lesson-07-data-generator/lecture/03-contract.md#какие-выборки-должен-поддерживать-полный-набор).
- [Сверка загрузок](../module-08/lesson-07-data-generator/lecture/03-contract.md#сверка-двух-загрузок). Сравни все семь полей с учётом повторов. В каждом направлении должно быть ноль расхождений.
