# 14. Администрирование и безопасность

[К карточкам](README.md) · [Модуль](../module-14/README.md)

## Урок 01

- [Как раздать права группе](../module-14/lesson-01-roles/lecture/01-membership.md) — `INHERIT` на ребре дает автоматическое использование объектных прав, `SET` — возможность сменить текущую роль, `ADMIN` — управление членством.
- [Цепочка разрешений и права по умолчанию](../module-14/lesson-01-roles/lecture/02-object-rights.md) — `GRANT ... ON ALL TABLES` действует на существующие объекты; `ALTER DEFAULT PRIVILEGES` определяет начальные права объектов конкретного создателя.

## Урок 02

- [От сокета до первой записи](../module-14/lesson-02-connections/lecture/01-routing.md) — Срабатывает первое совпавшее правило `pg_hba.conf`; отказ аутентификации не переводит соединение к следующему.
- [Профиль клиента и емкость пула](../module-14/lesson-02-connections/lecture/02-client.md) — У libpq `sslmode=verify-full` для TLS проверяет доверие к сертификату и имя хоста; `require` само по себе не требует совпадения имени.
- [Какой участок соединения видит сервер](../module-14/lesson-02-connections/lecture/03-transport.md) — `pg_stat_ssl.ssl = false` → на наблюдаемом соединении нет TLS; нет строки → по этому PID вывода о TLS нет.

## Урок 03

- [Две проверки одной строки](../module-14/lesson-03-row-security/lecture/01-policies.md) — `USING` фильтрует существующую версию, `WITH CHECK` проверяет предложенную; для прохождения нужен `TRUE`.
- [Проверка от лица обычного исполнителя](../module-14/lesson-03-row-security/lecture/02-owner.md) — Суперпользователь и `BYPASSRLS` обходят RLS; `FORCE ROW LEVEL SECURITY` распространяет политики на обычного владельца.

## Урок 04

- [Доступ из SQL](../module-14/lesson-04-configuration/lecture/01-source.md#чтение-параметра-внутри-запроса) — `current_setting(имя, true)` возвращает `text` или `NULL` при неизвестном имени.

- [Уровни, применение и возврат](../module-14/lesson-04-configuration/lecture/01-source.md) — В `pg_settings` читай `setting` вместе с `unit`, `context`, `source` и `pending_restart` в проверяемом сеансе.
- [Память и запись грязных страниц](../module-14/lesson-04-configuration/lecture/02-budget.md) — `shared_buffers` — общий буферный пул; `effective_cache_size` — оценка для планировщика без резервирования памяти.

## Урок 05

- [Когда версия освобождается](../module-14/lesson-05-vacuum/lecture/01-space.md) — Обычный `VACUUM` делает место пригодным для повторного использования; полностью свободный хвост иногда удается отсечь.
- [Когда просыпается очистка](../module-14/lesson-05-vacuum/lecture/02-thresholds.md) — В PostgreSQL 18 для обновлений и удалений порог равен `base + scale × reltuples` с верхним пределом `autovacuum_vacuum_max_threshold`, если он не равен −1.
- [Возраст транзакций и защита от оборачивания](../module-14/lesson-05-vacuum/lecture/03-freeze.md) — `age(relfrozenxid)` измеряется в идентификаторах транзакций; `age(datfrozenxid)` отражает старейшую границу базы.

## Урок 06

- [Запаздывание статистики и порог анализа](../module-14/lesson-06-statistics/lecture/01-schedule.md) — Для автоанализа сравнивают число вставок, обновлений и удалений со времени анализа с `base + scale × reltuples`.
- [Выборка, целевая детализация и цена](../module-14/lesson-06-statistics/lecture/02-sample.md) — `SET STATISTICS` меняет цель следующего сбора для столбца; для обновления данных планировщика нужен сам сбор.

## Урок 07

- [Что происходит сейчас](../module-14/lesson-07-observability/lecture/01-now.md) — `state='active'` совместимо с ожиданием; `wait_event_type` и `pg_blocking_pids` помогают отделить блокировку от других причин задержки.
- [Как сравнивать два интервала](../module-14/lesson-07-observability/lecture/02-counters.md) — Среднее время завершенных вызовов за интервал равно `Δtotal_exec_time / Δcalls` при положительной дельте и одной непрерывной серии.
- [Безопасный сбор планов и журналов](../module-14/lesson-07-observability/lecture/03-evidence.md) — `log_min_duration_statement=-1` выключает этот порог, `0` записывает длительность каждой завершенной команды; при положительном пороге срабатывает `≥`.
