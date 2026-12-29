"""15.01–02. Два восстановления по одной временной метке и два отрицательных контроля."""
import re
import time

from labs import require
from .cluster import (DATA, basebackup, check_rights, configure, entries, expect, initialize,
                      markers, sql, start, system_id, timeline, wait)


READ_LOG = "SET ROLE log_reader; SELECT current_user, count(*) FROM sandbox.log15"


def revoke_read(node):
    """Владелец таблицы отзывает право. Проверяем и каталог, и доступ от имени роли."""
    sql(node, "REVOKE SELECT ON sandbox.log15 FROM log_reader")
    expect(node, "SELECT has_table_privilege('log_reader', 'sandbox.log15', 'SELECT')", "f")
    sql(node, READ_LOG, admin=True, state="42501")


def backup(source, seed):
    source.command("mkdir", "/tmp/archive")
    initialize(source, seed, """
        track_commit_timestamp = on
        archive_mode = on
        archive_command = 'test ! -f /tmp/archive/%f && cp %p /tmp/archive/%f'
    """)
    sql(source, "CREATE ROLE sql_stream LOGIN REPLICATION; CREATE ROLE log_reader NOLOGIN", admin=True)
    markers(source)
    sql(source, """
        GRANT USAGE ON SCHEMA sandbox TO log_reader;
        GRANT SELECT ON sandbox.log15 TO log_reader;
    """)
    expect(source, READ_LOG, "log_reader|1", admin=True)
    origin = system_id(source), timeline(source)
    began = time.monotonic()
    basebackup(source, "/tmp/base")
    print(f"  Физическая копия и pg_verifybackup: {time.monotonic() - began:.3f} с")
    # В копии есть только 1. Сама строка 2 доказывает, что понадобился последующий WAL.
    sql(source, "INSERT INTO sandbox.log15 VALUES (2, 'before')")
    xid = sql(source, """
        BEGIN;
        DELETE FROM sandbox.log15 WHERE id = 1;
        INSERT INTO sandbox.log15 VALUES (3, 'error') RETURNING xmin;
        COMMIT;
    """)
    require(xid.isdecimal(), "Не получен XID ошибки")
    sql(source, "INSERT INTO sandbox.log15 VALUES (4, 'later')")
    revoke_read(source)
    print("  log_reader: до копии чтение разрешено, после записи 4 право отозвано (42501).")
    target = sql(source, f"SELECT pg_xact_commit_timestamp('{xid}'::xid)", admin=True)
    require(re.fullmatch(r"\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d{1,6})?\+00", target),
            "Нет точного времени COMMIT в UTC")
    expect(source, f"""
        SELECT bool_and((CASE id WHEN 2 THEN pg_xact_commit_timestamp(xmin) < '{target}'
                                WHEN 3 THEN pg_xact_commit_timestamp(xmin) = '{target}'
                                WHEN 4 THEN pg_xact_commit_timestamp(xmin) > '{target}' END) IS TRUE)
        FROM sandbox.log15
    """, "t", admin=True)
    require(entries(source) == "2|before\n3|error\n4|later", "Не воспроизведена ошибка")
    segment = sql(source, "SELECT pg_walfile_name(pg_current_wal_insert_lsn())", admin=True)
    require(re.fullmatch("[0-9A-F]{24}", segment), "Неизвестный сегмент")
    sql(source, "SELECT pg_switch_wal()", admin=True)
    wait(source, f"""EXISTS (SELECT FROM pg_stat_archiver
                  WHERE last_archived_wal = '{segment}' AND failed_count = 0)""", "архивация WAL")
    source.command("test", "-s", "/tmp/archive/" + segment)
    print(f"  system_identifier={origin[0]}, линия {origin[1]}, WAL={segment}, "
          f"XID={xid}, COMMIT={target}")
    # Переносим только закрытую копию и завершённые сегменты. После возврата
    # из блока Docker уничтожит оригинал. Никаких монтирований файлов хоста.
    archive = source.command("tar", "-C", "/tmp", "-czf", "-", "base", "archive")
    return archive, origin, segment, target


def unpack(node, archive):
    node.command("tar", "-C", "/tmp", "-xzf", "-", data=archive)
    node.command("mv", "/tmp/base", DATA)
    node.command("pg_verifybackup", DATA)


def recover(node, origin, target, inclusive, *, missing=False):
    # Для отрицательного контроля не позволяем pg_ctl принять подключение
    # только для чтения за успешное завершение recovery.
    configure(node, f"""
        archive_mode = off
        restore_command = 'cp /tmp/archive/%f %p'
        recovery_target_time = '{target}'
        recovery_target_timeline = '{origin[1]}'
        recovery_target_inclusive = {'on' if inclusive else 'off'}
        hot_standby = {'off' if missing else 'on'}
        recovery_target_action = '{"promote" if missing else "pause"}'
    """)
    node.command("touch", DATA + "/recovery.signal")
    start(node)
    require(not missing, "Сервер открылся без обязательного WAL")
    wait(node, "pg_is_in_recovery() AND pg_get_wal_replay_pause_state() = 'paused'", "пауза PITR")
    require(system_id(node) == origin[0], "Подменён кластер")
    expected = "2|before\n3|error" if inclusive else "1|original\n2|before"
    require(entries(node) == expected, "Остановка не на нужной стороне COMMIT")
    expect(node, "SHOW transaction_read_only", "on")
    expect(node, READ_LOG, "log_reader|2", admin=True)
    position = sql(node, "SELECT pg_last_wal_replay_lsn()", admin=True)
    require(re.fullmatch("[0-9A-F]+/[0-9A-F]+", position), "Не определена позиция остановки")
    print(f"  inclusive={'on' if inclusive else 'off'}: paused, LSN={position}, "
          f"только чтение, ключи {'2,3' if inclusive else '1,2'}, log_reader снова читает таблицу")
    sql(node, "SELECT pg_wal_replay_resume()", admin=True)
    wait(node, "NOT pg_is_in_recovery()", "выход из recovery")
    branch = timeline(node)
    require(branch > origin[1] and entries(node) == expected, "Не подтверждена новая ветвь")
    revoke_read(node)
    print("  На новой линии повторён отзыв SELECT у log_reader, проверен отказ 42501.")
    check_rights(node)
    expect(node, "SELECT count(*) FROM academy.orders", "31")
    expect(node, "INSERT INTO sandbox.log15 VALUES (5, 'probe') RETURNING id", "5")
    require(entries(node) == expected + "\n5|probe", "Новая запись не видна после восстановления")
    print(f"  Новая линия {branch}, sql_student записал и прочитал ключ 5.")
    return tuple(int(part, 16) for part in position.split("/"))


def run(docker, seed):
    print("15.01–02 · Физическая копия и PITR")
    with docker.node("source") as source:
        archive, origin, segment, target = backup(source, seed)
    # Здесь источника уже нет. Обе ветви восстанавливаем из одних и тех же байтов.
    print("  Исходный узел удалён. Восстанавливаем две ветви из одной копии и архива WAL.")
    positions = []
    for inclusive in (False, True):
        began = time.monotonic()
        with docker.node("restore") as restored:
            unpack(restored, archive)
            verified = time.monotonic()
            positions.append(recover(restored, origin, target, inclusive))
            print(f"  Создание узла, распаковка и проверка: {verified - began:.3f} с; "
                  f"от создания узла до проверки записи: {time.monotonic() - began:.3f} с")
    require(positions[0] < positions[1], "Ожидалась более поздняя остановка при inclusive=on")
    with docker.node("incomplete") as damaged:
        unpack(damaged, archive)
        damaged.command("mv", "/tmp/archive/" + segment, "/tmp/withheld")
        try:
            recover(damaged, origin, target, False, missing=True)
        except RuntimeError as exc:
            if "recovery ended before configured recovery target was reached" not in str(exc):
                raise
            print(f"  pg_verifybackup прошёл, без сегмента {segment} сервер не достиг цели PITR.")
        else:
            raise RuntimeError("Не обнаружена потеря WAL")
    with docker.node("corrupt") as damaged:
        unpack(damaged, archive)
        damaged.command("tee", DATA + "/PG_VERSION", data=b"00\n")
        damaged.command("pg_verifybackup", DATA, error=r"checksum mismatch.*PG_VERSION")
    print("  pg_verifybackup обнаружил несовпадение контрольной суммы повреждённого PG_VERSION.")
