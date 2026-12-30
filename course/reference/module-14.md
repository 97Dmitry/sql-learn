# 14. Администрирование и безопасность

[К карточкам](README.md) · [Модуль](../module-14/README.md)

## Урок 01

- [Роли, членство и наследование прав](../module-14/lesson-01-roles/lecture/01-membership.md) — `pg_has_role`: `MEMBER` — членство, `USAGE` — права роли доступны сейчас, `SET` — возможность принять роль. `ADMIN` относится к управлению членством.
- [Права на схемы, таблицы и столбцы](../module-14/lesson-01-roles/lecture/02-object-rights.md) — `GRANT ... ON ALL TABLES` охватывает существующие таблицы. `ALTER DEFAULT PRIVILEGES` задаёт права будущих объектов конкретного создателя.

## Урок 02

- [Выбор транспорта и правила pg_hba.conf](../module-14/lesson-02-connections/lecture/01-routing.md) — В `pg_hba.conf` применяется первая подходящая запись. После ошибки аутентификации следующие записи не проверяются.
- [Проверка сертификата и размер пула соединений](../module-14/lesson-02-connections/lecture/02-client.md) — Для TLS `verify-full` проверяет цепочку доверия и имя сервера, `verify-ca` только цепочку. `require` не требует совпадения имени.
- [Проверка TLS в pg_stat_ssl](../module-14/lesson-02-connections/lecture/03-transport.md) — `pg_stat_ssl.ssl = false` означает отсутствие TLS на данном участке. Если строки по PID нет, результат неизвестен.

## Урок 03

- [Политики защиты строк: USING и WITH CHECK](../module-14/lesson-03-row-security/lecture/01-policies.md) — `USING` отбирает существующие строки. `WITH CHECK` проверяет новые версии. Для допуска нужен `TRUE`; нарушение второй проверки отменяет команду.
- [Проверка RLS для владельца и пользователя](../module-14/lesson-03-row-security/lecture/02-owner.md) — `FORCE ROW LEVEL SECURITY` распространяет защиту на обычного владельца. Суперпользователь и `BYPASSRLS` сохраняют обход.

## Урок 04

- [Чтение параметра в запросе](../module-14/lesson-04-configuration/lecture/01-source.md#чтение-параметра-внутри-запроса) — `current_setting(имя, true)` возвращает `text` или `NULL` при неизвестном имени.
- [Источники параметров и применение изменений](../module-14/lesson-04-configuration/lecture/01-source.md) — `source` показывает источник действующего значения. `pending_restart` отмечает изменение в файле, требующее перезапуска.
- [Расход памяти и запись изменённых страниц](../module-14/lesson-04-configuration/lecture/02-budget.md) — `work_mem` относится к операции, для хеша учитывай `hash_mem_multiplier`. `shared_buffers` общий, `effective_cache_size` память не резервирует.

## Урок 05

- [Удаление старых версий и размер таблицы](../module-14/lesson-05-vacuum/lecture/01-space.md) — Обычный `VACUUM` использует `SHARE UPDATE EXCLUSIVE`. Отсечение свободного конца файла и `VACUUM FULL` требуют `ACCESS EXCLUSIVE`.
- [Пороги запуска автоочистки](../module-14/lesson-05-vacuum/lecture/02-thresholds.md) — Для мёртвых версий в PostgreSQL 18: `base + scale × max(reltuples, 0)` с пределом `autovacuum_vacuum_max_threshold`, если он не равен −1. Нужно строгое превышение.
- [Заморозка и возраст XID и MultiXact](../module-14/lesson-05-vacuum/lecture/03-freeze.md) — `age(relfrozenxid)` и `age(datfrozenxid)` измеряются в XID. Для MultiXact используй `mxid_age`.

## Урок 06

- [Когда срабатывает автоматический анализ](../module-14/lesson-06-statistics/lecture/01-schedule.md) — Порог автоанализа при известном числе строк: `base + scale × reltuples`. Считаются вставки, обновления и удаления после анализа.
- [Распределение значений в pg_stats и точность оценок](../module-14/lesson-06-statistics/lecture/02-sample.md) — `SET STATISTICS`: `0` отключает сбор по столбцу, `−1` возвращает `default_statistics_target`. `n_distinct < 0` кодирует долю от числа строк со знаком минус.

## Урок 07

- [Состояние сеанса и ожидания блокировок](../module-14/lesson-07-observability/lecture/01-now.md) — `active` совместимо с ожиданием. У неактивного клиента `query_start` относится к прошлому запросу.
- [Сравнение снимков накопительной статистики](../module-14/lesson-07-observability/lecture/02-counters.md) — Для непрерывного ряда при `Δcalls > 0` среднее за интервал равно `Δtotal_exec_time / Δcalls`. При отсутствии завершений среднее не определено.
- [Журналирование длительности и сбор планов](../module-14/lesson-07-observability/lecture/03-evidence.md) — `log_min_duration_statement`: `−1` отключает порог, `0` охватывает все завершённые команды, положительное значение срабатывает при длительности не меньше порога.
