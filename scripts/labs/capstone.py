"""15.08: наблюдаемые границы выпуска на двух строках учебного расписания."""
from .concurrency import begin_pair, waiting


async def publish(a, b, observer, probe, edition, *, commit):
    # Отдельные команды имитируют остановку издателя после записи первой строки.
    # Ключи — два целых литерала теста. Внешнего клиента или сетевого получателя нет.
    reserve = f"""INSERT INTO sandbox.schedule15 VALUES
        ({edition}, DATE '2024-04-01', DATE '2024-05-01', 'v1', 'batch-A', false)
        ON CONFLICT DO NOTHING RETURNING edition;"""
    first = f"INSERT INTO sandbox.slot15 VALUES ({edition},1,'08:30');"
    last = f"INSERT INTO sandbox.slot15 VALUES ({edition},2,'10:00');"
    visible = f"""SELECT pos, starts FROM sandbox.slot15 JOIN sandbox.schedule15 USING (edition)
                 WHERE edition={edition} AND NOT revoked ORDER BY pos;"""
    slots = "1|08:30:00\n2|10:00:00"
    await begin_pair(a, b)
    await a(reserve, str(edition))
    await a(first, count=1)
    await observer(visible)
    async with waiting(observer, probe, b, a, reserve, rows="" if commit else str(edition)):
        await a(last, count=1)
        await observer(visible)
        await a("COMMIT;" if commit else "ROLLBACK;")
    await observer(visible, slots if commit else "")
    if not commit:
        await b(first, count=1)
        await observer(visible)
        await b(last, count=1)
    await b(visible, slots)
    await b("COMMIT;")
    await observer(visible, slots)

    # Пустой RETURNING не подтверждает тождество параметров. Проверяем их отдельно.
    check = f"""SELECT (start_day,end_day,policy,batch) =
                    (DATE '2024-04-01',DATE '2024-05-01','v1','batch-A'), revoked
                FROM sandbox.schedule15 WHERE edition={edition};"""
    await a(reserve, count=0)
    await a(check, "t|f")
    await a(reserve.replace("05-01", "05-02"), count=0)
    await a(check.replace("05-01", "05-02"), "f|f")
    await observer(check, "t|f")
    await observer(visible, slots)
    return reserve, check, visible


async def run(a, b, observer, s):
    await a("""BEGIN;
        CREATE TABLE sandbox.schedule15 (
            edition integer PRIMARY KEY, start_day date NOT NULL, end_day date NOT NULL,
            policy text NOT NULL, batch text NOT NULL, revoked boolean NOT NULL
        );
        CREATE TABLE sandbox.slot15 (
            edition integer REFERENCES sandbox.schedule15, pos integer, starts time NOT NULL,
            PRIMARY KEY (edition,pos)
        );
        CREATE TABLE sandbox.received15 (
            edition integer PRIMARY KEY REFERENCES sandbox.schedule15, receipt integer NOT NULL,
            UNIQUE (edition,receipt)
        );
        CREATE TABLE sandbox.attempt15 (
            edition integer REFERENCES sandbox.schedule15, attempt integer, ack integer,
            PRIMARY KEY (edition,attempt),
            FOREIGN KEY (edition,ack) REFERENCES sandbox.received15 (edition,receipt)
        );
        COMMIT;""")
    await publish(a, b, observer, s["wait_edge"], 1, commit=True)
    reserve, check, visible = await publish(a, b, observer, s["wait_edge"], 2, commit=False)

    # Первый ответ потерян ПОСЛЕ независимой фиксации у получателя.
    evidence = """SELECT count(*),count(ack),
                    (SELECT count(*) FROM sandbox.received15 WHERE edition=2)
                  FROM sandbox.attempt15 WHERE edition=2;"""
    await a("INSERT INTO sandbox.attempt15 VALUES (2,1,NULL);")
    await b("INSERT INTO sandbox.received15 VALUES (2,71);")
    await observer(evidence, "1|0|1")
    await a("INSERT INTO sandbox.attempt15 VALUES (2,2,NULL);")
    await b("INSERT INTO sandbox.received15 VALUES (2,72) ON CONFLICT (edition) DO NOTHING;", count=0)
    await b("SELECT receipt FROM sandbox.received15 WHERE edition=2;", "71")
    # Реальное подтверждение другого выпуска не закрывает эту попытку.
    await a("INSERT INTO sandbox.attempt15 VALUES (1,1,71);", state="23503")
    await observer("SELECT count(*) FROM sandbox.attempt15 WHERE edition=1;", "0")
    await a("UPDATE sandbox.attempt15 SET ack=71 WHERE edition=2 AND attempt=2;", count=1)
    await observer(evidence, "2|1|1")

    # Отзыв и старый снимок читателя: запрет новых чтений не стирает уже увиденные строки.
    await a("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;")
    await a(check, "t|f")
    await b("UPDATE sandbox.schedule15 SET revoked=true WHERE edition=2;", count=1)
    await observer(visible)
    await a(visible, "1|08:30:00\n2|10:00:00")
    await a("COMMIT;")
    await a(reserve, count=0)
    await a(check, "t|t")
    await a(visible)
    await observer("SELECT edition,count(*) FROM sandbox.slot15 GROUP BY edition ORDER BY edition;",
                   "1|2\n2|2")
    await observer(evidence, "2|1|1")
    await a("DROP TABLE sandbox.attempt15, sandbox.received15, sandbox.slot15, sandbox.schedule15;")
    print("15.08: два ожидания B → A, COMMIT и ROLLBACK, параметры повтора, "
          "2 попытки / 1 приём, чужое подтверждение 23503, отзыв и старый снимок")
