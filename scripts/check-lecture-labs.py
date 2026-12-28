#!/usr/bin/env python3
"""Опыты с записью из 08.01–02, 09.03, 10.03–04 и 13.05. Только на своём одноразовом стенде."""
import argparse
import asyncio
import hashlib
import json
import os
import re
import subprocess
from contextlib import asynccontextmanager
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
CONTAINER = "sql-learn-verify-postgres"
TRIGGERS = "module-13/lesson-05-triggers/lecture"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def reviewed(chapter, index, digest):
    # Хеш всего блока до разделения на шаги. После изменения SQL нужен ручной разбор.
    text = (ROOT / "course" / chapter).read_text(encoding="utf-8")
    blocks = re.findall(r"^```sql\n(.*?)\n```$", text, re.M | re.S)
    require(index < len(blocks) and hashlib.sha256(blocks[index].encode()).hexdigest() == digest,
            f"Проверьте SQL вручную: {chapter}, блок {index + 1}")
    return blocks[index]


def verify_container():
    require(os.getenv("COURSE_CONTAINER", CONTAINER) == CONTAINER,
            f"Разрешён только {CONTAINER}")
    info, = json.loads(subprocess.check_output(
        ["docker", "inspect", "--type=container", CONTAINER], timeout=10))
    labels = info["Config"]["Labels"]
    mounts = info["Mounts"]
    require(info["Name"] == "/" + CONTAINER and info["Config"]["Image"] == "postgres:18"
            and labels.get("com.docker.compose.project") == "sql-learn-verify"
            and labels.get("com.docker.compose.service") == "postgres"
            and labels.get("com.docker.compose.project.config_files") == str(ROOT / "infra/verify.compose.yml")
            and info["State"].get("Health", {}).get("Status") == "healthy"
            and info["HostConfig"]["NetworkMode"] == "none"
            and info["HostConfig"]["Tmpfs"] == {"/var/lib/postgresql": ""}
            and len(mounts) == 1 and mounts[0]["Type"] == "bind" and not mounts[0]["RW"]
            and mounts[0]["Source"] == str(ROOT / "db/init")
            and mounts[0]["Destination"] == "/docker-entrypoint-initdb.d",
            "Контейнер не соответствует одноразовому infra/verify.compose.yml")
    return info["Id"]  # Не разрешать имя заново между проверкой и открытием сеансов.


@asynccontextmanager
async def session(container):
    proc = await asyncio.create_subprocess_exec(
        "docker", "exec", "-i", "--user", "postgres", "-e", "LC_ALL=C", "-e", "PGCLIENTENCODING=UTF8",
        "-e", "PGOPTIONS=-c search_path=pg_catalog -c statement_timeout=10s "
        "-c lock_timeout=3s -c idle_in_transaction_session_timeout=30s",
        container, "psql", "-XAtqw", "-P", "null=∅", "-v", "ON_ERROR_STOP=on",
        "-h", "/var/run/postgresql", "-p", "5432", "-U", "sql_student", "-d", "sql_learn",
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE)
    # docker exec передаёт два потока независимо: сообщение об ожидаемом отказе
    # может прийти позже следующего \echo. Границы шагов читаем только из stdout.
    diagnostics = asyncio.create_task(proc.stderr.read())

    async def run(sql, rows="", *, count=None, state="00000", notice_from=None):
        # При ожидаемой ошибке отправляется одна команда. Не скрываем ошибки подготовки.
        states = (state,) if isinstance(state, str) else state
        stop = "on" if states == ("00000",) else "off"
        proc.stdin.write(f"\\set ON_ERROR_STOP {stop}\n{sql}\n\\echo END_STEP :SQLSTATE :ROW_COUNT\n".encode())
        await proc.stdin.drain()
        output = []
        while True:
            line = await asyncio.wait_for(proc.stdout.readline(), 15)
            if not line:
                errors = (await asyncio.wait_for(diagnostics, 5)).decode(errors="replace")
                raise RuntimeError(f"psql завершился на {sql[:80]}: {output} {errors}")
            text = line.decode().rstrip("\r\n")
            if text.startswith("END_STEP "):
                break
            output.append(text)
        _, actual, affected = text.split()
        require(actual in states and (count is None or str(count) == affected),
                f"{sql[:80]}: ожидались {state}, строк {count}; получено {text}: {output}")
        if actual == "00000" and rows is not None:
            expected = rows.splitlines()
            if notice_from is not None:
                expected.append('Asynchronous notification "edition_ready13" with payload "ready" '
                                f'received from server process with PID {notice_from}.')
            require(output == expected, f"{sql[:80]}: ожидалось {expected}, получено {output}")
        return actual, output

    try:
        # PID нужен для проверки отправителя. Оба подключения — только под учебной ролью.
        proc.stdin.write(b"SELECT pg_backend_pid();\n")
        await proc.stdin.drain()
        pid = int(await asyncio.wait_for(proc.stdout.readline(), 10))
        await run("""
            SELECT current_database() = 'sql_learn' AND current_user = 'sql_student'
               AND session_user = current_user AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
               AND current_setting('server_version_num')::int / 10000 = 18
               AND inet_client_addr() IS NULL AND has_schema_privilege('sandbox','CREATE')
               AND NOT has_schema_privilege('academy','CREATE')
               AND NOT has_schema_privilege('public','CREATE')
               AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace = 'academy'::regnamespace
                               AND has_table_privilege(oid,'INSERT,UPDATE,DELETE,TRUNCATE'))
            FROM pg_roles WHERE rolname = current_user;
        """, "t")
        yield run, pid
    finally:
        proc.stdin.close()
        try:
            await asyncio.wait_for(proc.wait(), 5)
        except asyncio.TimeoutError:
            proc.kill()
            await proc.wait()
            raise
        finally:
            diagnostics.cancel()


async def assignment(a, block):
    _, result = await a(block, None)
    require(sorted(result) == ["дом|0.01|12", "дом|99.99|1"], f"08.01: {result}")
    for values, code in [("('дома', 1, 1)", "22001"), ("('ок', 99.995, 1)", "22003"),
                         ("('ок', 1, '12'::text)", "42804")]:
        await a(f"INSERT INTO sandbox.labels08 VALUES {values};", state=code)
        await a("ROLLBACK TO SAVEPOINT probe;")
    await a("SELECT count(*) FROM sandbox.labels08;", "2")
    await a("ROLLBACK;")
    print("08.01: присвоение, явное приведение, 22001, 22003, 42804")


async def documents(a, block):
    setup, preview, update, result = block.split("\n\n")
    await a(setup, count=8)
    await a(preview, '1|10\n2|∅\n5|null\n8|"20"')
    await a(update, count=4)
    await a(update, count=0)
    await a(result, """1|{"view": {"rows": 20, "theme": "dark"}}
2|{"view": {"rows": 20}}
3|{}
4|{"view": {"rows": 20}}
5|{"view": {"rows": 20}}
6|∅
7|{"view": []}
8|{"view": {"rows": 20}}""")
    print("08.02: JSON, UPDATE 4 → UPDATE 0, ROLLBACK")


async def parents(a, block):
    setup, update = block.split("\nUPDATE ")
    await a(setup, count=4)
    for parent, code in [(10, "23514"), (99, "23503")]:
        await a("SAVEPOINT bad_parent;")
        await a(f"UPDATE sandbox.folder09 SET parent_id = {parent} WHERE id = 10;", state=code)
        await a("ROLLBACK TO bad_parent;")
    await a("UPDATE " + update, "10|20\n20|10\n30|10\n40|∅")
    print("09.03: 23514, 23503, допустимый для FK цикл, ROLLBACK")


async def after_wait(a, pid_b, statement, *, commit=True):
    """Команда B должна ждать именно A. Снимаем блокировку только после наблюдения."""
    task = asyncio.create_task(statement)
    try:
        deadline = asyncio.get_running_loop().time() + 2
        while True:
            if task.done():
                await task
                raise RuntimeError("Команда B завершилась без ожидаемой блокировки")
            _, result = await a(f"SELECT pg_backend_pid() = ANY(pg_blocking_pids({pid_b}));", None)
            if result == ["t"]:
                break
            require(asyncio.get_running_loop().time() < deadline, "Не подтверждено ожидание B → A")
            await asyncio.sleep(0.02)
        await a("COMMIT;" if commit else "ROLLBACK;")
        await task
    finally:
        if not task.done():
            task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def begin_pair(a, b):
    await asyncio.gather(a("BEGIN ISOLATION LEVEL READ COMMITTED;"),
                         b("BEGIN ISOLATION LEVEL READ COMMITTED;"))


async def recheck(a, b, pid_b, setup, edit, upsert, merge):
    await a(setup)
    await begin_pair(a, b)
    read = "SELECT id, rev, body FROM sandbox.note10 WHERE id=1;"
    await a(read, "1|1|base")
    await b(read, "1|1|base")
    await a(edit, "1|2|A", count=1)
    await after_wait(a, pid_b, b(edit.replace("body='A'", "body='B'"), count=0))
    await b("SELECT rev,body FROM sandbox.note_history10 WHERE id=1 ORDER BY rev;", "1|base\n2|A")
    await b("COMMIT;")
    for key, operation in [(2, upsert), (3, merge)]:
        await begin_pair(a, b)
        await a(f"INSERT INTO sandbox.note10 VALUES ({key},1,'A');", count=1)
        await b(f"SELECT id FROM sandbox.note10 WHERE id={key};")
        if key == 2:
            await after_wait(a, pid_b, b(operation, "2|2|B", count=1))
            await b("COMMIT;")
        else:
            await after_wait(a, pid_b, b(operation, state="23505"))
            await b("ROLLBACK;")
    await a("SELECT id,rev,body FROM sandbox.note10 ORDER BY id;", "1|2|A\n2|2|B\n3|1|A")
    print("10.03: три ожидания B → A, отказ устаревшей версии, ON CONFLICT обновил, MERGE 23505")


async def constraints(a, b, pid_b, setup):
    await a(setup)
    for key, commit in [(1, True), (2, False)]:
        await begin_pair(a, b)
        await a(f"INSERT INTO sandbox.item10 VALUES ({key * 10},{key});")
        await b(f"SELECT id FROM sandbox.item10 WHERE shelf_id={key};")
        delete = f"DELETE FROM sandbox.shelf10 WHERE id={key};"
        await after_wait(a, pid_b, b(delete, state="23503") if commit else b(delete, count=1),
                         commit=commit)
        await b("ROLLBACK;" if commit else "COMMIT;")
    await a("SELECT id FROM sandbox.shelf10;", "1")
    await a("SELECT id,shelf_id FROM sandbox.item10;", "10|1")
    await begin_pair(a, b)
    await a("INSERT INTO sandbox.slot10 VALUES ('[10,14)');")
    await b("INSERT INTO sandbox.slot10 VALUES ('[14,17)');", count=1)
    await b("COMMIT;")
    await b("BEGIN ISOLATION LEVEL READ COMMITTED;")
    await b("SELECT during FROM sandbox.slot10 WHERE during && '[13,14)'::int4range;")
    await after_wait(a, pid_b, b("INSERT INTO sandbox.slot10 VALUES ('[13,14)');", state="23P01"))
    await b("ROLLBACK;")
    await begin_pair(a, b)
    await a("INSERT INTO sandbox.slot10 VALUES ('[30,34)');")
    await after_wait(a, pid_b, b("INSERT INTO sandbox.slot10 VALUES ('[33,35)');", count=1),
                     commit=False)
    await b("COMMIT;")
    await a("SELECT during FROM sandbox.slot10 ORDER BY lower(during);", "[10,14)\n[14,17)\n[33,35)")
    print("10.04: четыре ожидания B → A, FK 23503, EXCLUDE 23P01, обе ветви с откатом")


async def forest(a, b, setup, cycle):
    await a(setup)
    await a("UPDATE sandbox.folder13 SET parent_id = NULL WHERE false;", state="25000")
    begin, update, _, rollback = cycle.splitlines()
    await a(begin)
    await a(update, state="23514")
    await a(rollback)
    read = "SELECT id, parent_id FROM sandbox.folder13 ORDER BY id;"
    await a(read, "1|∅\n2|∅\n3|1")
    await a(begin)
    await b(begin)
    left = "UPDATE sandbox.folder13 SET parent_id = 2 WHERE id = 1;"
    right = "UPDATE sandbox.folder13 SET parent_id = 1 WHERE id = 2;"
    await a(left, count=1)
    # SSI не обещает ни конкретного проигравшего, ни отказа именно на COMMIT.
    retry, move, result = b, right, "1|2\n2|∅\n3|1"
    state, _ = await b(right, state=("00000", "40001"))
    if state == "40001":
        await b(rollback)
        await a("COMMIT;")
    else:
        state, _ = await a("COMMIT;", state=("00000", "40001"))
        if state == "40001":
            await b("COMMIT;")
            retry, move, result = a, left, "1|∅\n2|1\n3|1"
        else:
            await b("COMMIT;", state="40001")
    await retry(begin)
    await retry(move, state="23514")
    await retry(rollback)
    await retry(read, result)
    print("13.05: массовый цикл 23514, конфликт 40001, повтор 23514")


async def signal(a, b, sender, setup, pending):
    await a(setup)
    listen = "LISTEN edition_ready13;"
    unlisten = "UNLISTEN edition_ready13;"
    await b(listen)
    await b(pending)
    await a("BEGIN; INSERT INTO sandbox.edition13 VALUES (7,'Draft');")
    await a(pending, "7")
    await b(pending)
    await a("ROLLBACK;")
    await b(pending)
    await b("BEGIN ISOLATION LEVEL READ COMMITTED;")
    await b(pending)
    await a("BEGIN; INSERT INTO sandbox.edition13 VALUES (8,'Spring'),(9,'Summer');")
    await b(pending)
    await a("COMMIT;")
    await b(pending, "8\n9")
    await b("COMMIT;", notice_from=sender)
    await b(pending, "8\n9")
    await b(unlisten)
    await a("INSERT INTO sandbox.edition13 VALUES (10,'Autumn');")
    await b(listen)
    await b(pending, "8\n9\n10")
    await b(unlisten)
    print("13.05: откат без сигнала, две строки до доставки, одно уведомление, повтор подписки")


async def main(*, sandbox):
    labels = reviewed("module-08/lesson-01-insert/lecture/02-values.md", 1,
                      "45a62d1049951357905621bdc6583cc853f78bf42a7a4a7570f29ce13ec601d8")
    doc = reviewed("module-08/lesson-02-update/lecture/03-json-path.md", 1,
                   "41d193039f5ee8d12357152c932c9f2c3e0c03b68dd13bb347b07be737a452fb")
    fk = reviewed("module-09/lesson-03-foreign-keys/lecture/04-parent.md", 0,
                  "0cbacfb98b69ee387f97cf6e66e7db459c7fffe48d84ca1d6abe5490f11f04be")
    revisions = [reviewed("module-10/lesson-03-isolation/lecture/03-recheck.md", i, digest)
                 for i, digest in enumerate([
                     "5138bb6da7fa625a50e2ba71f4eb48dfae9e596190a097567c23112b75c83aa2",
                     "59d006502addf3833ffd5c1361b4c386bca1069b600860480065259fcfe6cb11",
                     "54ff96b51d12bf12a59e2ad154a1f90e6ca22ebb1586415f994c455f199cb6f6",
                     "96fe04fb6239379efc05003203cb8345a368b8fe5086907875baf7349e694158",
                 ])]
    conflicts = reviewed("module-10/lesson-04-locking/lecture/03-constraints.md", 0,
                         "e3084de18f136359db28eb87d3e31f91db8bfbb9d6b539e8b3adf9de85d512ed")
    tree = reviewed(f"{TRIGGERS}/03-forest.md", 0,
                    "d9c98f2669ccb8b909c9a04588d0aa2e34933fd591e6cd3cbd7426a68f9df728")
    cycle = reviewed(f"{TRIGGERS}/03-forest.md", 1,
                     "809f5633e7541832f7527dcf793e83f9d145e030599aa36d72dc767f8c29c5a8")
    events = reviewed(f"{TRIGGERS}/04-signal.md", 0,
                      "ef7e96a8767df0d52b69eeb84bedf0d3dc913c076dae2c0c12e7e7c529a911bf")
    pending = reviewed(f"{TRIGGERS}/04-signal.md", 1,
                       "c17915e9c5ad9ef1260b4e2b4f02d6974991978d8f1182f96fb3f0707baf533f")
    if not sandbox:
        print("Отпечатки блоков лекционных опытов совпали. SQL опытов не выполнялся.")
        return

    container = verify_container()
    empty = """SELECT NOT EXISTS (SELECT FROM pg_class WHERE relnamespace = 'sandbox'::regnamespace)
                  AND NOT EXISTS (SELECT FROM pg_proc WHERE pronamespace = 'sandbox'::regnamespace)
                  AND NOT EXISTS (SELECT FROM pg_type WHERE typnamespace = 'sandbox'::regnamespace);"""
    async with session(container) as (a, pid_a), session(container) as (b, pid_b):
        require(pid_a != pid_b, "Нужны независимые сеансы")
        await a(empty, "t")
        await assignment(a, labels)
        await documents(a, doc)
        await parents(a, fk)
        await b(empty, "t")
        await recheck(a, b, pid_b, *revisions)
        await constraints(a, b, pid_b, conflicts)
        await forest(a, b, tree, cycle)
        await signal(a, b, pid_a, events, pending)
        # До этой точки дошли только после успешного создания своих объектов.
        await a("""BEGIN;
                   DROP TABLE sandbox.note_history10, sandbox.note10, sandbox.item10, sandbox.shelf10, sandbox.slot10;
                   DROP TABLE sandbox.pending13, sandbox.edition13, sandbox.folder13;
                   DROP FUNCTION sandbox.announce13(), sandbox.check_forest13();
                   COMMIT;""")
        await b(empty, "t")
    print("Проверка завершена, в sandbox нет таблиц, функций и типов.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--static", action="store_true", help="сверить отпечатки без Docker и подключения к БД")
    mode.add_argument("--sandbox", action="store_true",
                      help="выполнить DDL и DML в пустой sandbox одноразового стенда")
    args = parser.parse_args()
    try:
        asyncio.run(main(sandbox=args.sandbox))
    except (RuntimeError, OSError, ValueError, subprocess.SubprocessError, asyncio.TimeoutError) as exc:
        raise SystemExit(f"Проверка остановлена: {exc}")
