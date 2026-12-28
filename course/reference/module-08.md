# 08. Изменение данных

[К карточкам](README.md) · [Модуль](../module-08/README.md)

## Урок 01

- [Песочница и граница отката](../module-08/lesson-01-insert/lecture/01-scope.md) — В `psql` с обычным автокоммитом успешная отдельная команда вне блока фиксируется; внутри блока исход решает `COMMIT` или `ROLLBACK`.
- [Пропуск столбца и явное значение](../module-08/lesson-01-insert/lecture/02-values.md) — Пропуск или `DEFAULT` запрашивает умолчание; явный `NULL` проходит обычные проверки столбца.
- [Присвоение в `varchar(n)`](../module-08/lesson-01-insert/lecture/02-values.md#присвоение-и-явное-приведение) — Лишние обычные пробелы отбрасываются, значащий остаток даёт `22001`; явное приведение к `varchar(n)` усекает и его.
- [Поток строк и владение номером](../module-08/lesson-01-insert/lecture/03-source.md) — `OVERRIDING USER VALUE` игнорирует входные identity; явный номер с `OVERRIDING SYSTEM VALUE` сам по себе последовательность не продвигает.

## Урок 02

- [Одновременное присваивание](../module-08/lesson-02-update/lecture/01-set.md) — Правая часть присваивания видит старые поля целевой строки; имя целевой колонки слева не квалифицируется.
- [Одна цель и несколько событий](../module-08/lesson-02-update/lecture/02-source.md) — В `UPDATE … FROM` при нескольких совпадениях выбирается одна строка источника без гарантии, какая именно.
- [Запись по пути](../module-08/lesson-02-update/lecture/03-json-path.md) — При SQL-`NULL` вместо замены `jsonb_set_lax` применяет `use_json_null` по умолчанию; варианты: `delete_key`, `return_target`, `raise_exception`. [Форма пути](module-02.md#урок-07).

## Урок 03

- [Множество удаляемых ключей](../module-08/lesson-03-delete/lecture/01-targets.md) — `DELETE … USING` удаляет целевую строку при наличии подходящего совпадения; кратность пар не умножает число удалений этой строки.
- [Выбор действия и граница таблицы](../module-08/lesson-03-delete/lecture/02-truncate.md) — `TRUNCATE` требует `ACCESS EXCLUSIVE`, не принимает `WHERE`, по умолчанию использует `CONTINUE IDENTITY` и `RESTRICT`.

## Урок 04

- [Старое и новое состояние](../module-08/lesson-04-returning/lecture/01-versions.md) — В PostgreSQL 18 `RETURNING old.x, new.x` показывает образы целевой строки; у обычной вставки старый образ отсутствует, у удаления — новый.
- [Обмен через результат и общий снимок](../module-08/lesson-04-returning/lecture/02-pipeline.md) — Изменяющий CTE выполняется один раз до конца; другие части команды получают его результат через `RETURNING`, не через повторное чтение цели.

## Урок 05

- [Ключ конфликта и кандидат на вставку](../module-08/lesson-05-upsert/lecture/01-conflict.md) — `DO UPDATE` требует цели конфликта; `excluded` — предложенная строка, псевдоним таблицы — существующая.
- [Сопоставление и первая применимая ветвь](../module-08/lesson-05-upsert/lecture/02-merge.md) — `MERGE` классифицирует кандидатов по `ON` и применяет первое подходящее `WHEN`; `merge_action()` доступна в его `RETURNING`.

## Урок 06

- [Серверный и клиентский ввод](../module-08/lesson-06-copy/lecture/01-channel.md) — `COPY … FROM STDIN` передает поток по соединению; `\copy` читает файлы там, где запущен `psql`.
- [Ошибка строки и судьба партии](../module-08/lesson-06-copy/lecture/02-failures.md) — В PG18 `ON_ERROR ignore` пропускает ошибки преобразования `COPY FROM` в `text/csv`; `REJECT_LIMIT` задает положительный предел пропуска.

## Урок 07

- [До загрузки](../module-08/lesson-07-data-generator/lecture/03-contract.md#проверка-исходной-таблицы) — `relation_ok`, `columns_ok`, `nullability_ok`, `primary_key_ok`, `initial_indexes_ok` должны быть истинны. [Повторяемость](../module-08/lesson-07-data-generator/lecture/03-contract.md#сверка-двух-загрузок) — расхождения `0` и `0` по семи полям.

- [Конечный поток и распределение](../module-08/lesson-07-data-generator/lecture/01-series.md) — Целочисленная `generate_series` включает достижимую конечную границу; шаг ноль ошибочен, несовместимое направление дает пустой набор.
- [Повторяемость и восстановление](../module-08/lesson-07-data-generator/lecture/02-seed.md) — `setseed(x)` для `-1 ≤ x ≤ 1` задает дальнейший поток псевдослучайных чисел сеанса; соответствие чисел ключам нужно обеспечить отдельно.
- [Данные для следующих модулей](../module-08/lesson-07-data-generator/lecture/03-contract.md) — `sandbox.events`: 2 000 строк → `workloads_ok IS NULL`, `full_sample_ok = false`; 200 000 → семь базовых проверок и [шесть минимумов](../module-08/lesson-07-data-generator/lecture/03-contract.md#какие-выборки-должен-поддерживать-полный-набор) обязательны для `full_sample_ok = true`.
