"""Расписание сеансов. Выход из ожидания разрешён только после наблюдения извне."""
import asyncio
from contextlib import asynccontextmanager

from . import require
from .storage import before


@asynccontextmanager
async def waiting(observer, probe, waiter, holder, sql, **expected):
    """Сверить три снимка из руководства: до команды, во время ожидания и после него."""
    await observer(probe)
    task = asyncio.create_task(waiter(sql, **expected))
    try:
        deadline = asyncio.get_running_loop().time() + 3
        while True:
            if task.done():
                await task
                raise RuntimeError("Команда завершилась до наблюдения блокировки")
            _, rows = await observer(probe, None)
            if rows == [f"{waiter.pid}|{holder.pid}"]:
                break
            require(asyncio.get_running_loop().time() < deadline,
                    f"Не подтверждено ожидание {waiter.name} → {holder.name}")
            await asyncio.sleep(0.02)
        yield task
        await task
        await observer(probe)
    finally:
        if not task.done():
            task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def begin_pair(a, b, isolation="READ COMMITTED"):
    begin = f"BEGIN ISOLATION LEVEL {isolation};"
    await asyncio.gather(a(begin), b(begin))


async def serial_conflict(a, b, left, right):
    """Завершить две несовместимые записи SSI. Вернуть сеанс для повтора всей транзакции."""
    await a(left, count=1)
    state, _ = await b(right, state=("00000", "40001"))
    if state == "40001":
        await b("ROLLBACK;")
        await a("COMMIT;")
        return b
    state, _ = await a("COMMIT;", state=("00000", "40001"))
    if state == "40001":
        await b("COMMIT;")
        return a
    await b("COMMIT;", state="40001")
    return b


async def snapshots(a, b, s):
    await a(s["bins"], "1|5\n2|0")
    transfer, rollback = before(s["transfer"], "ROLLBACK;")
    await a(transfer, "1|5\n2|0\n1|3\n2|2\n1|3\n2|2")
    read = "SELECT bin,qty FROM sandbox.bins10 ORDER BY bin;"
    await b(read, "1|5\n2|0")
    await a(rollback)
    await a(read, "1|5\n2|0")
    start, failure = before(s["recovery"], "UPDATE sandbox.bins10 SET qty=-1")
    invalid, recover = before(failure, "ROLLBACK TO extra;")
    await a(start, "1|5")
    await a(invalid, state="23514")
    await a(read, state="25P02")
    await a(recover, "4")
    await a(read, "1|5\n2|0")
    print("10.01: незавершённый перевод не виден B, 23514 → 25P02 → SAVEPOINT, полный откат")

    await a(s["rates"], "1|120")
    read = "SELECT rate FROM sandbox.rate10 WHERE id=1;"
    await a("BEGIN ISOLATION LEVEL REPEATABLE READ;")
    await a(read, "120")
    await b("BEGIN;")
    await b(read, "120")
    await b("UPDATE sandbox.rate10 SET rate=130 WHERE id=1 RETURNING rate;", "130")
    await a(read, "120")
    await b("COMMIT;")
    await a(read, "120")
    await a("UPDATE sandbox.rate10 SET rate=140 WHERE id=1;", state="40001")
    await a("ROLLBACK;")
    await a(read, "130")
    print("10.02: снимок RR 120 → 120 → 120, отказ записи 40001, новый снимок 130")

    await a(s["shifts"], "\n".join(f"{team}|{i}|t" for team in range(1, 5) for i in (1, 2)))
    read = "SELECT id FROM sandbox.duty10 WHERE team={} AND on_call ORDER BY id;"
    for team, level in [(1, "READ COMMITTED"), (2, "REPEATABLE READ")]:
        await a(f"BEGIN ISOLATION LEVEL {level};")
        await a(read.format(team), "1\n2")
        change = s["phantom"].replace("team=1", f"team={team}").replace("(1,3,true)", f"({team},3,true)")
        await b(change, "1|t\n2|t")
        await a(read.format(team), "2\n3" if team == 1 else "1\n2")
        await a("COMMIT;")
        await a(read.format(team), "2\n3")

    for team, level in [(3, "REPEATABLE READ"), (4, "SERIALIZABLE")]:
        await begin_pair(a, b, level)
        for client in (a, b):
            await client(read.format(team), "1\n2")
        _, left, _, right = s["disjoint"].replace("team=3", f"team={team}").splitlines()
        if team == 3:
            await a(left, count=1)
            await b(right, count=1)
            await a("COMMIT;")
            await b("COMMIT;")
            await a(read.format(team), count=0)
        else:
            retry = await serial_conflict(a, b, left, right)
            await retry("BEGIN ISOLATION LEVEL SERIALIZABLE;")
            await retry(read.format(team), "1" if retry is a else "2")
            await retry("COMMIT;")
    print("10.03: смена ключей при одинаковом числе строк, потеря дежурства в RR, отказ SSI")


async def recheck(a, b, observer, s):
    await a(s["revisions"])
    await begin_pair(a, b)
    read = "SELECT id, rev, body FROM sandbox.note10 WHERE id=1;"
    await a(read, "1|1|base")
    await b(read, "1|1|base")
    await a(s["edit"], "1|2|A", count=1)
    async with waiting(observer, s["wait_edge"], b, a, s["edit"].replace("body='A'", "body='B'"), count=0):
        await a("COMMIT;")
    await b("SELECT rev,body FROM sandbox.note_history10 WHERE id=1 ORDER BY rev;", "1|base\n2|A")
    await b("COMMIT;")
    for key in (2, 3):
        await begin_pair(a, b)
        await a(f"INSERT INTO sandbox.note10 VALUES ({key},1,'A');", count=1)
        await b(f"SELECT id FROM sandbox.note10 WHERE id={key};")
        sql = s["insert_conflict"] if key == 2 else s["merge_conflict"]
        expected = {"rows": "2|2|B", "count": 1} if key == 2 else {"state": "23505"}
        async with waiting(observer, s["wait_edge"], b, a, sql, **expected):
            await a("COMMIT;")
        await b("COMMIT;" if key == 2 else "ROLLBACK;")
    await a("SELECT id,rev,body FROM sandbox.note10 ORDER BY id;", "1|2|A\n2|2|B\n3|1|A")
    print("10.03: три ожидания B → A, отказ устаревшей версии, ON CONFLICT обновил, MERGE 23505")


async def locks(a, b, observer, s):
    await a(s["queue"], "1|ready\n2|ready\n3|ready")
    await begin_pair(a, b)
    await a("SELECT id FROM sandbox.jobs10 WHERE id=1 FOR UPDATE;", "1")
    await b.reject("SELECT id FROM sandbox.jobs10 WHERE id=1 FOR SHARE NOWAIT;", "55P03")
    await b("ROLLBACK;")
    for key in [2, 1]:
        await b("BEGIN;")
        _, result = await b(s["lease"], None, count=1)
        require(result[0].startswith(f"{key}|B|1|") and not result[0].endswith("|∅"),
                f"Неверная выдача из очереди: {result}")
        await b("SELECT until_at > transaction_timestamp() FROM sandbox.jobs10 WHERE owner_id='B';", "t")
        await b("ROLLBACK;")
        if key == 2:
            await a("ROLLBACK;")
    print("10.04: NOWAIT 55P03, SKIP LOCKED получил 2, после снятия блокировки — 1")

    await a(s["constraints"])
    for key, commit in [(1, True), (2, False)]:
        await begin_pair(a, b)
        await a(f"INSERT INTO sandbox.item10 VALUES ({key * 10},{key});")
        await b(f"SELECT id FROM sandbox.item10 WHERE shelf_id={key};")
        delete = f"DELETE FROM sandbox.shelf10 WHERE id={key};"
        expected = {"state": "23503"} if commit else {"count": 1}
        async with waiting(observer, s["wait_edge"], b, a, delete, **expected):
            await a("COMMIT;" if commit else "ROLLBACK;")
        await b("ROLLBACK;" if commit else "COMMIT;")
    await a("SELECT id FROM sandbox.shelf10;", "1")
    await a("SELECT id,shelf_id FROM sandbox.item10;", "10|1")
    await begin_pair(a, b)
    await a("INSERT INTO sandbox.slot10 VALUES ('[10,14)');")
    await b("INSERT INTO sandbox.slot10 VALUES ('[14,17)');", count=1)
    await b("COMMIT;")
    await b("BEGIN ISOLATION LEVEL READ COMMITTED;")
    await b("SELECT during FROM sandbox.slot10 WHERE during && '[13,14)'::int4range;")
    async with waiting(observer, s["wait_edge"], b, a,
                       "INSERT INTO sandbox.slot10 VALUES ('[13,14)');", state="23P01"):
        await a("COMMIT;")
    await b("ROLLBACK;")
    await begin_pair(a, b)
    await a("INSERT INTO sandbox.slot10 VALUES ('[30,34)');")
    async with waiting(observer, s["wait_edge"], b, a,
                       "INSERT INTO sandbox.slot10 VALUES ('[33,35)');", count=1):
        await a("ROLLBACK;")
    await b("COMMIT;")
    await a("SELECT during FROM sandbox.slot10 ORDER BY lower(during);", "[10,14)\n[14,17)\n[33,35)")
    print("10.04: четыре ожидания B → A, FK 23503, EXCLUDE 23P01, обе ветви с откатом")


async def deadlock(a, b, observer, s):
    await a(s["pair"], "1\n2")
    _, begin, a1, _, begin_b, b1, _, a2, _, b2 = s["deadlock"].splitlines()
    await a(begin)
    await a(a1, "1")
    await b(begin_b)
    await b(b1, "2")
    # Сначала отдельное ожидание с тайм-аутом, без цикла.
    await b("SAVEPOINT before_wait; SET LOCAL lock_timeout = '1s';")
    async with waiting(observer, s["wait_edge"], b, a, b2, state="55P03"):
        await observer("SELECT current_setting('transaction_read_only');", "on")
    await b("ROLLBACK TO before_wait;")
    # Теперь обе транзакции удерживают свои первые блокировки и запрашивают чужие.
    states = ("00000", "40P01")
    async with waiting(observer, s["wait_edge"], a, b, a2, rows="2", state=states) as first:
        second, _ = await b(b2, "1", state=states)
    require(sorted((first.result()[0], second)) == list(states), "Ожидался ровно один 40P01")
    await a("ROLLBACK;")
    await b("ROLLBACK;")
    await observer(f"SELECT count(*) FROM pg_locks WHERE pid IN ({a.pid},{b.pid}) AND NOT granted;", "0")
    print("10.05–06: наблюдатель подтвердил ожидание B → A до 55P03 и A → B до взаимоблокировки 40P01")


def notice(channel, payload, pid):
    return f'Asynchronous notification "{channel}" with payload "{payload}" received from server process with PID {pid}.'


async def coordination(a, b, s):
    start, other, end = s["advisory"].split("\n-- ")
    await a(start, "t")
    await a(s["held"], "1")
    await b(other.split("\n", 1)[1], "f|t")
    await a(end.split("\n", 1)[1])
    await a(s["held"], "0")
    await b(start, "t")
    await b("ROLLBACK;")
    listen, send, receive = s["notify"].split("\n-- ")
    await a(listen)
    await b(send.split("\n", 1)[1])
    batch1 = notice("course_jobs10", "batch-1", b.pid)
    batch2 = notice("course_jobs10", "batch-2", b.pid)
    await a(receive.split("\n", 1)[1], f"1\n{batch1}\n{batch2}")
    print("10.07: освобождение транзакционной блокировки, доставка двух разных сообщений из трёх")


async def run(a, b, observer, s):
    await snapshots(a, b, s)
    await recheck(a, b, observer, s)
    await locks(a, b, observer, s)
    await deadlock(a, b, observer, s)
    await coordination(a, b, s)
    await a("""DROP TABLE sandbox.bins10, sandbox.rate10, sandbox.duty10, sandbox.note_history10,
                      sandbox.note10, sandbox.jobs10, sandbox.item10, sandbox.shelf10,
                      sandbox.slot10, sandbox.pair10;""")
