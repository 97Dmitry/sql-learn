"""Контрольные входы для 08.07. Передаём строки из памяти, без доступа к работам ученика."""
from datetime import datetime, timedelta

from . import require
from .storage import before


TABLE = """CREATE TABLE sandbox.events (
    event_id bigint PRIMARY KEY, account_id integer NOT NULL, occurred_at timestamptz NOT NULL,
    state text NOT NULL, channel text NOT NULL, amount numeric(10,2) NOT NULL, note text);"""
FIELDS = "event_id, account_id, occurred_at, state, channel, amount, note"
DIFFERENCES = f"""
    WITH a AS (SELECT {FIELDS} FROM sandbox.events_base),
         b AS (SELECT {FIELDS} FROM sandbox.events)
    SELECT (SELECT count(*) FROM (TABLE a EXCEPT ALL TABLE b) l),
           (SELECT count(*) FROM (TABLE b EXCEPT ALL TABLE a) r);"""


def batches(n):
    """Независимая тестовая нагрузка для COPY. В каждый пакет входит тысяча счетов."""
    epoch = datetime(2024, 1, 1)
    # Вращаем позиции отказов, включая счёт 42 из примера с частичным индексом.
    shifts = (*range(24), 41)
    for batch in range(n // 1000):
        rows = []
        for i in range(1000):
            key = batch * 1000 + i + 1
            percent = (i - shifts[batch % len(shifts)]) % 100
            state = "failed" if not percent else "pending" if percent < 20 else "ok"
            channel = "web" if state == "ok" else "app"
            instant = epoch + timedelta(minutes=key - 1)
            note = f"заказ {key}" if key % 10 else r"\N"
            cents = key % 1000000 + 1
            rows.append(f"{key}\t{i+1}\t{instant}+00\t{state}\t{channel}\t"
                        f"{cents//100}.{cents%100:02d}\t{note}\n")
        yield "".join(rows).encode()


async def load(a, ddl, n):
    await a(TABLE)
    await a(ddl, "t|t|t|t|t")
    await a(f"COPY sandbox.events ({FIELDS}) FROM STDIN;", count=n, copy=batches(n))


async def prepare(a, s):
    ddl, data = before(s["sample"], "WITH overall AS (")
    await a(ddl, "f|f|f|f|f")
    await a("BEGIN;")
    await load(a, ddl, 2000)
    await a(data, "2000|t|t|t|t|t|t|t|0|0|0|2|0|0|∅|f")
    await a("SAVEPOINT bad_key; UPDATE sandbox.events SET event_id=-9223372036854775808 "
            "WHERE event_id=10;", count=1)
    await a(data, "2000|f|f|t|t|t|t|t|0|0|0|2|0|0|∅|f")
    await a("ROLLBACK TO bad_key; RELEASE bad_key;")
    for change, flags in (
        ("ALTER TABLE sandbox.events SET UNLOGGED;", "f|t|t|t|t"),
        ("ALTER TABLE sandbox.events ALTER amount TYPE numeric(12,2);", "t|f|t|t|t"),
        ("ALTER TABLE sandbox.events ADD NOT NULL note NOT VALID;", "t|t|f|t|t"),
        ("ALTER TABLE sandbox.events ALTER account_id DROP NOT NULL;"
         " ALTER TABLE sandbox.events ADD NOT NULL account_id NOT VALID;", "t|t|f|t|t"),
        ("ALTER TABLE sandbox.events DROP CONSTRAINT events_pkey;", "t|t|t|f|f"),
        ("CREATE INDEX extra ON sandbox.events(state);", "t|t|t|t|f"),
    ):
        await a("SAVEPOINT initial;")
        await a(change)
        await a(ddl, flags)
        await a("ROLLBACK TO initial; RELEASE initial;")
    await a("ALTER TABLE sandbox.events ALTER account_id DROP NOT NULL;"
            " UPDATE sandbox.events SET account_id=NULL WHERE account_id=77;", count=2)
    await a(ddl, "t|t|f|t|t")
    await a(data, "2000|t|t|f|t|t|t|t|0|0|0|2|0|0|∅|f")
    await a("ROLLBACK;")

    for run in (1, 2):
        await a("BEGIN;")
        await load(a, ddl, 200000)
        await a(data, "200000|t|t|t|t|t|t|t|42|45|8|200|8|417|t|t")
        _, rows = await a(s["sizes"], None)
        heap, indexes, total = map(int, rows[0].split("|"))
        require(heap > 0 and indexes > 0 and total >= heap + indexes, "08.07: проверьте размеры")
        if run == 1:
            await a("ALTER TABLE sandbox.events RENAME TO events_base;")
        await a("COMMIT;")
    await a(DIFFERENCES, "0|0")
    print("08.07: DDL, 2 000 строк, две загрузки по 200 000, разности 0/0 по семи полям")


async def workload_limits(a, data):
    """Довести все шесть счётчиков до минимума. Затем нарушать ровно одно условие."""
    february = "occurred_at >= '2024-02-01 00:00+00' AND occurred_at < '2024-03-01 00:00+00'"
    march = "occurred_at >= '2024-03-01 00:00+00' AND occurred_at < '2024-04-01 00:00+00'"
    filters = (
        f"account_id=9 AND {february}", f"account_id=4 AND {march}",
        "account_id=4 AND state='failed'", "account_id=17", "account_id=5 AND state='failed'",
    )
    limits = [21, 2, 2, 16, 6, 51]

    async def move(condition, change, n):
        await a(f"""UPDATE sandbox.events SET {change} WHERE event_id IN (
                    SELECT event_id FROM sandbox.events WHERE {condition}
                    ORDER BY event_id DESC LIMIT {n});""", count=n)

    async def reduce_counter(i, n):
        if i < len(filters):
            await move(filters[i], "account_id=6", n)
            return
        # Сохранить долю отказов в первой половине и не затронуть счета 4 и 5.
        await move(f"{february} AND state='failed' AND account_id NOT IN (4,5)",
                   "state='ok',channel='web'", n)
        await move("occurred_at<'2024-02-01 00:00+00' AND state='ok' AND account_id NOT IN (4,5)",
                   "state='failed',channel='app'", n)

    await a("BEGIN;")
    # Два последних мартовских отказа счёта 4 входят в оба сечения.
    for i, n in ((2, 6), (1, 41), (0, 21), (3, 184), (4, 2), (5, 366)):
        await reduce_counter(i, n)
    base = "200000|t|t|t|t|t|t|t|"
    await a(data, base + "|".join(map(str, limits)) + "|t|t")
    for i in range(len(limits)):
        await a("SAVEPOINT shortage;")
        await reduce_counter(i, 1)
        expected = limits.copy()
        expected[i] -= 1
        await a(data, base + "|".join(map(str, expected)) + "|f|f")
        await a("ROLLBACK TO shortage; RELEASE shortage;")
    await a("ROLLBACK;")


async def controls(a, s):
    # После замеров: даже отменённый UPDATE меняет физическое состояние страниц.
    _, data = before(s["sample"], "WITH overall AS (")
    await a("BEGIN; UPDATE sandbox.events SET amount=0.05-amount WHERE event_id IN (1,2);", count=2)
    await a(data, "200000|t|t|t|t|t|t|t|42|45|8|200|8|417|t|t")
    await a(DIFFERENCES, "2|2")
    await a("UPDATE sandbox.events SET account_id=6 WHERE state='failed' AND account_id=5;", count=8)
    await a(data, "200000|t|t|t|t|t|t|t|42|45|8|200|0|417|f|f")
    await a("ROLLBACK;")
    await workload_limits(a, data)
    await a(DIFFERENCES, "0|0")
    await a("DROP TABLE sandbox.events, sandbox.events_base;")
    print("08.07: перестановка сумм обнаружена (2/2); проверены шесть минимумов и дефицит одной строки")
