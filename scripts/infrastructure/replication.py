"""15.03–04. Физическая реплика, остановка прежнего писателя, новая линия и новый резерв."""
import re
import time

from labs import require
from .cluster import (DATA, basebackup, check_rights, entries, expect, initialize, markers,
                      sql, start, stop, system_id, timeline, wait)
from .docker import UPSTREAM


def streaming(primary, standby):
    origin = system_id(primary), timeline(primary)
    expect(primary, """SELECT current_setting('synchronous_commit'),
                              current_setting('synchronous_standby_names') = ''""", "on|t")
    basebackup(standby, DATA, host=UPSTREAM, standby=True)
    start(standby)
    require(system_id(standby) == origin[0], "Реплика создана от другого кластера")
    wait(standby, f"""EXISTS (SELECT FROM pg_stat_wal_receiver
                  WHERE status='streaming' AND received_tli = {origin[1]})""",
         "приём WAL с линии ведущего")
    wait(primary, """EXISTS (SELECT FROM pg_stat_replication
                 WHERE state='streaming' AND sync_state='async' AND usename='sql_stream')""",
         "отправитель WAL")
    expect(standby, "SELECT pg_is_in_recovery(), current_setting('transaction_read_only')",
           "t|on")
    sql(standby, "INSERT INTO sandbox.log15 VALUES (99, 'forbidden')", state="25006")
    print(f"  system_identifier={origin[0]}, линия {origin[1]}, streaming, async, "
          "synchronous_commit=on. Запись на резерве отклонена: 25006.")
    return origin


def flushed(primary):
    position = sql(primary, "SELECT pg_current_wal_flush_lsn()", admin=True)
    require(re.fullmatch("[0-9A-F]+/[0-9A-F]+", position), "Не получена позиция сброса WAL")
    return position


class Behind(RuntimeError):
    """Контрольная позиция не достигнута либо недоступна."""


def promote(old, candidate, origin, minimum):
    # Пока есть право записи у прежнего узла, повышение исключено даже при нулевом лаге.
    old.assert_stopped()
    require(candidate.docker is old.docker and system_id(candidate) == origin[0],
            "Неизвестный источник физической копии")
    # В этом опыте pg_basebackup стартует с контрольной точки на текущей линии.
    # На произвольном кластере потребовалась бы также проверка истории ветвления.
    expect(candidate, """SELECT pg_is_in_recovery(), pg_get_wal_replay_pause_state(), timeline_id
                           FROM pg_control_checkpoint()""",
           f"t|not paused|{origin[1]}", admin=True)
    require(re.fullmatch("[0-9A-F]+/[0-9A-F]+", minimum), "Некорректная граница WAL")
    if sql(candidate, f"SELECT pg_last_wal_replay_lsn() >= '{minimum}'::pg_lsn") != "t":
        raise Behind(f"Не подтверждено применение WAL до {minimum}")
    candidate.command("pg_ctl", "-D", DATA, "-w", "-t", "20", "promote")
    expect(candidate, "SELECT pg_is_in_recovery(), current_setting('transaction_read_only')",
           "f|off")
    require(timeline(candidate) > origin[1], "После повышения не сменилась линия времени")


def disconnected(primary, standby, origin):
    # Отдельная авария после планового переключения. Обрываем доставку ДО записи.
    stop(standby)
    wait(primary, "NOT EXISTS (SELECT FROM pg_stat_replication)", "отключение реплики")
    expect(primary, "SHOW synchronous_commit", "on")
    expect(primary, "INSERT INTO sandbox.log15 VALUES (5, 'local') RETURNING id", "5")
    gate = flushed(primary)
    primary.fence()
    start(standby)
    expect(standby, "SELECT array_agg(id ORDER BY id) FROM sandbox.log15", "{1,2,3,4}")
    replay = sql(standby, "SELECT pg_last_wal_replay_lsn()")
    try:
        promote(primary, standby, origin, gate)
    except Behind:
        expect(standby, "SELECT pg_is_in_recovery(), current_setting('transaction_read_only')",
               "t|on")
        print(f"  Ведущий подтвердил 5 без связи с резервом и остановлен. После запуска резерва "
              f"видны только 1,2,3,4. Граница {gate}, применение {replay or 'неизвестно'}. "
              "Повышение запрещено, резерв остался в режиме чтения.")
    else:
        raise RuntimeError("Повышен узел без подтверждённой записи")


def run(docker, seed):
    print("15.03–04 · Физическая репликация и плановая смена ведущего")
    with docker.node("primary") as old:
        initialize(old, seed, "wal_receiver_status_interval = '1s'")
        sql(old, "CREATE ROLE sql_stream LOGIN REPLICATION", admin=True)
        markers(old)
        with docker.node("standby", source=old) as candidate:
            origin = streaming(old, candidate)
            require(entries(candidate) == "1|original", "Не прочитан исходный маркер")
            sql(candidate, "SELECT pg_wal_replay_pause()", admin=True)
            wait(candidate, "pg_get_wal_replay_pause_state() = 'paused'", "остановка применения")
            sql(old, "INSERT INTO sandbox.log15 VALUES (2, 'confirmed')")
            gate = flushed(old)
            wait(candidate, f"pg_last_wal_receive_lsn() >= '{gate}'::pg_lsn", "получение маркера")
            expect(candidate, f"SELECT pg_last_wal_replay_lsn() < '{gate}'::pg_lsn", "t")
            require(entries(candidate) == "1|original", "При паузе ведущее изменение уже видно")
            positions = sql(candidate, "SELECT pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn()")
            print(f"  paused, граница {gate}, приём|применение {positions}: ключа 2 ещё нет.")
            sql(candidate, "SELECT pg_wal_replay_resume()", admin=True)
            wait(candidate, f"pg_last_wal_replay_lsn() >= '{gate}'::pg_lsn", "применение маркера")
            before = "1|original\n2|confirmed"
            require(entries(candidate) == entries(old) == before, "Свежий снимок не видит маркер")
            replay = sql(candidate, "SELECT pg_last_wal_replay_lsn()")
            print(f"  После возобновления применение {replay}, в новом снимке видны 1,2.")

            # Закрыт вход для новых команд сценария, проверяем отсутствие оставшихся клиентов.
            expect(old, """SELECT count(*) FROM pg_stat_activity
                         WHERE backend_type = 'client backend' AND pid <> pg_backend_pid()""",
                   "0", admin=True)
            try:
                promote(old, candidate, origin, gate)
            except RuntimeError as exc:
                if "прежний узел не остановлен" not in str(exc):
                    raise
                print("  Резерв догнал ведущего, но прежний узел ещё работает. Повышение запрещено.")
            else:
                raise RuntimeError("Повышение допущено до изоляции")
            began = time.monotonic()
            stop(old)
            old.fence()
            promote(old, candidate, origin, gate)
            check_rights(candidate)
            expect(candidate, "INSERT INTO sandbox.log15 VALUES (3, 'new') RETURNING id", "3")
            require(entries(candidate) == before + "\n3|new", "Потеря маркера при переключении")
            writable = time.monotonic()
            print(f"  Прежний контейнер остановлен (exited). Новая линия {timeline(candidate)}, "
                  f"sql_student записал и прочитал 3. От начала остановки: {writable - began:.3f} с.")
            with docker.node("rebuilt", source=candidate) as rebuilt:
                new_origin = streaming(candidate, rebuilt)
                sql(candidate, "INSERT INTO sandbox.log15 VALUES (4, 'replicated')")
                after = flushed(candidate)
                wait(rebuilt, f"pg_last_wal_replay_lsn() >= '{after}'::pg_lsn", "новая реплика")
                require(entries(rebuilt) == entries(candidate) == before + "\n3|new\n4|replicated",
                        "Пересобранная реплика расходится с новым ведущим")
                old.assert_stopped()
                print(f"  Новый резерв применил WAL до {after} или дальше; ключи 1–4 совпали. "
                      f"От начала остановки до проверки резерва: {time.monotonic() - began:.3f} с.")
                disconnected(candidate, rebuilt, new_origin)
