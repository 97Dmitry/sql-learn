# 13. Серверная логика

[К карточкам](README.md) · [Модуль](../module-13/README.md)

## Урок 01

- [Сигнатура функции и возвращаемое значение](../module-13/lesson-01-sql-functions/lecture/01-signature.md) — Перегрузку определяют схема, имя и типы `IN` и `INOUT`. Явный `NULL` не включает `DEFAULT`.
- [Функции, возвращающие набор строк](../module-13/lesson-01-sql-functions/lecture/02-sets.md) — `RETURNS TABLE` задаёт имена и типы столбцов набора. Порядок строк определяет внешний `ORDER BY`.

## Урок 02

- [Категории изменчивости и видимость данных](../module-13/lesson-02-attributes/lecture/01-volatility.md) — `provolatile`: `i` — результат постоянен при тех же аргументах, `s` — постоянен в команде, `v` — может меняться между вызовами (по умолчанию).
- [Обработка NULL и параллельное выполнение](../module-13/lesson-02-attributes/lecture/02-safety.md) — При `STRICT` и аргументе `NULL` скалярный результат равен `NULL`, в `FROM` у функции с набором нет строк. По умолчанию действует `PARALLEL UNSAFE`.

## Урок 03

- [Блоки PL/pgSQL и присваивание результатов запроса](../module-13/lesson-03-plpgsql/lecture/01-blocks.md) — `SELECT … INTO STRICT`: ровно одна строка; нет строк — `P0002`, несколько — `P0003`.
- [Условия, циклы и возврат нескольких строк](../module-13/lesson-03-plpgsql/lecture/02-control.md) — `RETURN NEXT` добавляет строку, `RETURN QUERY` — результат запроса. Обе команды продолжают выполнение.
- [Обработка исключений и откат изменений блока](../module-13/lesson-03-plpgsql/lecture/03-errors.md) — `GET DIAGNOSTICS` читает `ROW_COUNT`; `GET STACKED DIAGNOSTICS` в обработчике читает сведения об исключении.

## Урок 04

- [Создание процедуры и вызов через CALL](../module-13/lesson-04-procedures/lecture/01-call.md) — `CALL` возвращает одну строку со значениями `OUT` и `INOUT`, если такие параметры есть.
- [Завершение транзакции внутри процедуры](../module-13/lesson-04-procedures/lecture/02-boundaries.md) — Внутренний `COMMIT` требует допустимой цепочки `CALL` или `DO` вне внешнего блока транзакции. При `SECURITY DEFINER` или `SET` процедуры он запрещён.

## Урок 05

- [События, время и уровень срабатывания триггера](../module-13/lesson-05-triggers/lecture/01-events.md) — При нуле затронутых строк `FOR EACH STATEMENT` срабатывает один раз, `FOR EACH ROW` — ни разу.
- [Запись старой и новой цены в журнал](../module-13/lesson-05-triggers/lecture/02-history.md) — `WHEN (OLD.x IS DISTINCT FROM NEW.x)` учитывает переходы к `NULL` и обратно.
- [Проверка иерархии на циклы после обновления](../module-13/lesson-05-triggers/lecture/03-forest.md) — `40001` требует повтора всей транзакции; `23514` с `acyclic_parent` в этом примере означает цикл.
- [Запись событий и отправка уведомлений из триггера](../module-13/lesson-05-triggers/lecture/04-signal.md) — Сначала зафиксируй `LISTEN`, затем прочитай таблицу. Повторяй чтение по сигналу и после восстановления подписки.

## Урок 06

- [Перемещение курсора и срок его действия](../module-13/lesson-06-cursors/lecture/01-portal.md) — Обычный курсор закрывается в конце транзакции. `WITH HOLD` сохраняет его после успешного `COMMIT` в том же сеансе.
- [Курсоры и циклы по строкам в PL/pgSQL](../module-13/lesson-06-cursors/lecture/02-loops.md) — `refcursor` содержит имя портала. `FOR … IN SELECT` использует курсор неявно; команды тела выполняются отдельно на каждой итерации.

## Урок 07

- [Значения и идентификаторы в динамическом SQL](../module-13/lesson-07-safe-functions/lecture/01-names.md) — `USING` передаёт значения, `%I` оформляет одно имя, `%L` — литерал. `%s` вставляет текст без экранирования.
- [Права вызывающего и владельца функции](../module-13/lesson-07-safe-functions/lecture/02-authority.md) — `SECURITY INVOKER` использует права вызывающего, `SECURITY DEFINER` — владельца. Ограничь `EXECUTE` в транзакции создания.
