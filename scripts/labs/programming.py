"""Модуль 13: вызовы, границы фиксации и эффекты триггеров."""
from . import require
from .concurrency import notice, serial_conflict
from .storage import before


async def functions(a, s):
    await a(s["net"], "19.00|18.00|∅")
    await a(s["lines"], "18|129.90\n19|25.50\n0")
    explain, query = before(s["tax"], "SELECT sandbox.tax_part(NULL)")
    _, plan = await a(explain, None)
    require(plan, "13.02: EXPLAIN не вернул план")
    await a("""SELECT provolatile, proisstrict, proparallel FROM pg_proc
               WHERE oid='sandbox.tax_part(numeric)'::regprocedure;""", "i|t|s")
    await a(query, "∅|5.00")
    await a(s["item_qty"], "1|∅")
    setup, end = before(s["preview"], "ROLLBACK;")
    await a(setup, "1|row\n2|row\n3|end")
    await a("SELECT step,marker FROM sandbox.preview(0);", "1|end")
    await a("SELECT count(*) FROM sandbox.preview(5);", "6")
    for value in ("NULL", "-1", "6"):
        await a.reject(f"SELECT step FROM sandbox.preview({value});", "22023")
    await a(end)
    await a(s["exception"], "1")
    print("13.01–03: скалярная и табличная функции, STRICT, границы, откат подблока")


async def procedures(a, b, s):
    await a(s["finish"], "1|f\n2|t\n3|f\n1\n0\n1|t\n2|t\n3|f")
    # На третьей строке остановить обработку после двух внутренних COMMIT AND CHAIN.
    await a("""BEGIN;
        CREATE TABLE sandbox.batch_job (
            id integer PRIMARY KEY, done boolean NOT NULL,
            CONSTRAINT stop_at_three CHECK (id <> 3 OR NOT done));
        INSERT INTO sandbox.batch_job VALUES (1,false),(2,false),(3,false);
        COMMIT;""")
    setup, call = before(s["drain"], "CALL sandbox.drain();")
    await a(setup)
    await a("BEGIN;")
    await a(call, state="2D000")
    await a("ROLLBACK;")
    check = "SELECT id,done FROM sandbox.batch_job ORDER BY id;"
    await b(check, "1|f\n2|f\n3|f")
    await a(call, state="23514")
    await b(check, "1|t\n2|t\n3|f")
    await a("ALTER TABLE sandbox.batch_job DROP CONSTRAINT stop_at_three;")
    await a(call)
    await b(check, "1|t\n2|t\n3|t")
    await a("DROP PROCEDURE sandbox.drain(); DROP TABLE sandbox.batch_job;")
    print("13.04: ROW_COUNT 1 → 0, CALL в блоке 2D000, две частичные фиксации и продолжение")


async def triggers(a, b, s):
    setup, update = before(s["audit"], "UPDATE sandbox.offer13 SET price=10;")
    first, second, report, end = update.splitlines()
    await a(setup, "1|10\n2|∅\n3|5")
    await a(first, count=3)
    await a(second, count=1)
    await a("UPDATE sandbox.offer13 SET price=0 WHERE false;", count=0)
    await a(report, "2|∅|10\n3|5|10")
    await a("SELECT count(DISTINCT noted_at), bool_and(writer=current_user) FROM sandbox.audit13;", "1|t")
    await a("SAVEPOINT old_price; UPDATE sandbox.offer13 SET price=NULL WHERE id=3;")
    await a(report, "2|∅|10\n3|5|10\n3|10|∅")
    await a("ROLLBACK TO old_price;")
    await a(report, "2|∅|10\n3|5|10")
    await a("SELECT price FROM sandbox.offer13 WHERE id=3;", "10")
    await a(end)
    print("13.05: журнал различает NULL и повтор значения; откат вернул цену и состав журнала")

    await a(s["tree"])
    await a("UPDATE sandbox.folder13 SET parent_id = NULL WHERE false;", state="25000")
    begin, update, _, rollback = s["cycle"].splitlines()
    await a(begin)
    await a(update, state="23514")
    await a(rollback)
    read = "SELECT id, parent_id FROM sandbox.folder13 ORDER BY id;"
    await a(read, "1|∅\n2|∅\n3|1")
    await a(begin)
    await b(begin)
    left = "UPDATE sandbox.folder13 SET parent_id = 2 WHERE id = 1;"
    right = "UPDATE sandbox.folder13 SET parent_id = 1 WHERE id = 2;"
    retry = await serial_conflict(a, b, left, right)
    await retry(begin)
    await retry(left if retry is a else right, state="23514")
    await retry(rollback)
    await retry(read, "1|∅\n2|1\n3|1" if retry is a else "1|2\n2|∅\n3|1")
    print("13.05: триггер команды при нуле строк, массовый цикл 23514, конфликт 40001, повтор 23514")

    await a(s["events"])
    listen, unlisten = "LISTEN edition_ready13;", "UNLISTEN edition_ready13;"
    pending = s["pending"]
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
    await b("COMMIT;", notice("edition_ready13", "ready", a.pid))
    await b(pending, "8\n9")
    await b(unlisten)
    await a("INSERT INTO sandbox.edition13 VALUES (10,'Autumn');")
    await b(listen)
    await b(pending, "8\n9\n10")
    await b(unlisten)
    await a("""BEGIN; DROP TABLE sandbox.pending13, sandbox.edition13, sandbox.folder13;
               DROP FUNCTION sandbox.announce13(), sandbox.check_forest13(); COMMIT;""")
    print("13.05: откат без сигнала, две записи до доставки, одно уведомление, повтор подписки")


async def run(a, b, s):
    await functions(a, s)
    await procedures(a, b, s)
    await triggers(a, b, s)
    await a(s["portal"], "13|15.00\n3|20.00\n5|79.90\n15|79.90\n18|129.90")
    await a("FETCH NEXT FROM prices13;", state="34000")
    await a("""BEGIN READ ONLY;
               DECLARE saved13 CURSOR WITH HOLD FOR SELECT n FROM generate_series(1,3) n ORDER BY n;
               FETCH NEXT FROM saved13; COMMIT;""", "1")
    await b("FETCH NEXT FROM saved13;", state="34000")
    await a("FETCH ALL FROM saved13; CLOSE saved13;", "2\n3")
    setup, end = before(s["by_key"], "ROLLBACK;")
    await a(setup, "2|1299.00")
    for args in ["'other',40", "'cost',NULL", "NULL,40"]:
        await a.reject(f"SELECT id FROM sandbox.first_product13({args});", "22023")
    await a("SELECT id FROM sandbox.first_product13('cost', 2000);", count=0)
    await a(end)
    print("13.06–07: FETCH и MOVE, WITH HOLD только в исходном сеансе, проверка параметров")
