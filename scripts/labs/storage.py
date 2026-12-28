"""Модули 08 и 09. Изменения и отрицательные проверки внутри откатываемых опытов."""


def before(sql, marker):
    """Вставить контроль между командами проверенного блока, сохранив сам текст."""
    start, rest = sql.split("\n" + marker, 1)
    return start, marker + rest


async def changes(a, s):
    await a(s["arrivals"])
    await a(s["defaults"], "a|1|new\nb|1|∅\nc|4|new")
    await a.reject("INSERT INTO sandbox.arrivals(code) VALUES ('d'),('a');", "23505")
    await a("SELECT count(*) FROM sandbox.arrivals;", "3")
    await a(s["insert_source"], "sku:LAP-100|2|new\nsku:LAP-110|2|new")
    await a(s["labels"], "дом|0.01|12\nдом|99.99|1", ordered=False)
    for values, code in [("('дома', 1, 1)", "22001"), ("('ок', 99.995, 1)", "22003"),
                         ("('ок', 1, '12'::text)", "42804")]:
        await a.reject(f"INSERT INTO sandbox.labels08 VALUES {values};", code)
    await a("SELECT count(*) FROM sandbox.labels08; ROLLBACK;", "2")
    print("08.01: DEFAULT, NULL, атомарность INSERT, присвоение 22001/22003/42804")

    for name, preview, result in (
        ("subtract", "1|10|7|3\n2|6|4|2", "1|7|0\n2|4|0\n3|5|0\n4|0|0"),
        ("grouped_update", "1|2|13\n2|2|9", "1|13\n2|9\n3|5\n4|0"),
    ):
        await a(s["stock"])
        check, update = before(s[name], "UPDATE ")
        await a(check, preview, ordered=False)
        await a(update, result)
    setup, preview, update, result = s["document"].split("\n\n")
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
    print("08.02: прежние значения, кратность UPDATE FROM, JSON UPDATE 4 → 0")

    await a(s["cases"])
    await a(s["cascade"], "1|11\n1|12\n3|∅\n2\n4\n21\n41")
    await a(s["cases"])
    await a("SAVEPOINT filled; DELETE FROM sandbox.notes;", count=4)
    await a.reject("TRUNCATE sandbox.cases RESTRICT;", "0A000")
    await a("ROLLBACK TO filled;")
    await a(s["truncate"], "4|4\n0|0")
    print("08.03: DELETE с каскадом, TRUNCATE с пустой дочерней таблицей и вместе с ней")

    initial = "∅|1\n∅|2\n∅|3"
    await a(s["jobs"], initial, ordered=False)
    await a(s["returning"], "1|8|10\n2|∅|2\n1|8|10|2\n2|∅|2|∅", ordered=False)
    await a(s["jobs"], initial, ordered=False)
    preview, pipeline = before(s["pipeline"], "WITH moved AS")
    move, result = before(pipeline, "SELECT id,state FROM sandbox.jobs")
    await a("SAVEPOINT empty_history; INSERT INTO sandbox.history VALUES (3,'old',1);")
    await a(preview, "1|∅\n3|3", ordered=False)
    await a.reject(move, "23505")
    await a("SELECT id FROM sandbox.jobs ORDER BY id; SELECT state FROM sandbox.history;", "1\n2\n3\nold")
    await a("ROLLBACK TO empty_history;")
    await a(preview, "1|∅\n3|∅", ordered=False)
    await a(move, "3|2|2|0")
    await a(result, "2|new\n1|done\n3|done")
    print("08.04: OLD/NEW, перенос в одном снимке, сохранность источника при 23505")

    for name, returned, final in (
        ("upsert", "a|2|3\nd|∅|1", "a|3|7\nb|4|9\nc|1|3\nd|1|9"),
        ("merge", "UPDATE|a|t\nINSERT|d|t\nUPDATE|c|f", "a|3|7|t\nb|4|9|t\nc|1|3|f\nd|1|9|t"),
    ):
        await a(s["feed"])
        write, check = before(s[name], "SELECT code,rev,qty")
        await a.reject(write.replace("('b',3,8)", "('a',4,8)"), "21000")
        await a(write, returned, count=len(returned.splitlines()), ordered=False)
        await a(write, count=0)
        await a(check, final)
    print("08.05: 21000 при повторе ключа в команде, повтор всей партии меняет 0 строк")

    await a(s["intake"])
    load = "COPY sandbox.intake(code,qty,note) FROM STDIN WITH (FORMAT csv, HEADER MATCH);"
    csv = 'code,qty,note\na,2,\nb,0,""\nc,,"отдел, ""Б"""\n'
    await a.reject(load, "22P04", copy=[b"qty,code,note\n"])
    await a(load, count=3, copy=[csv.encode()])
    await a(s["export"], 'a|2|∅|t|∅\nb|0||f|0\nc|∅|отдел, "Б"|f|10\n' + csv)
    await a(s["intake"])
    load = "COPY sandbox.intake(code,qty,note) FROM STDIN WITH (FORMAT csv, ON_ERROR ignore, REJECT_LIMIT 1);"
    await a.reject(load, "22P02", copy=[b"a,10,ok\nb,no,broken\nc,bad,broken\n"])
    await a.reject(load, "23514", copy=[b"a,10,ok\nb,-1,broken\n"])
    await a("SELECT count(*) FROM sandbox.intake;", "0")
    await a(load, count=2, copy=[b"a,10,ok\nb,no,broken\nc,0,ok\n"])
    await a("SELECT code,qty FROM sandbox.intake ORDER BY code; ROLLBACK;", "a|10\nc|0")
    print("08.06: CSV через STDIN/STDOUT, заголовок, пустая строка и NULL, предел отбраковки")


async def constraints(a, s):
    await a(s["parcel"], "1|2|300|ожидает\n2|3|240|∅\n1|600", ordered=False)
    await a(s["identity"], "1|2")
    setup, check = before(s["offer"], "SELECT code, fixed")
    await a(setup)
    for values in ("NULL,NULL", "1,10", "0,NULL", "NULL,101"):
        await a.reject(f"INSERT INTO sandbox.offer VALUES ('C',{values});", "23514")
    await a(check, "A|2.00|∅\nB|∅|10.00")
    setup, end = before(s["one_label"], "ROLLBACK;")
    await a(setup)
    await a.reject("INSERT INTO sandbox.labels(tenant,label) VALUES (7,NULL);", "23505")
    await a(end)
    print("09.01–02: вычисляемая колонка, identity, CHECK, UNIQUE NULLS NOT DISTINCT")

    setup, check = before(s["route"], "SELECT id,shop")
    await a(setup)
    for values in ("2,9", "2,NULL", "NULL,9"):
        await a.reject(f"INSERT INTO sandbox.route VALUES (12,{values});", "23503")
    await a(check, "10|1|9\n11|∅|∅")
    setup, repair = before(s["deferred"], "INSERT INTO sandbox.batch")
    await a(setup, "7")
    await a.reject("SET CONSTRAINTS sandbox.part_batch IMMEDIATE;", "23503")
    await a(repair)
    setup, update = before(s["parent"], "UPDATE ")
    await a(setup, count=4)
    for parent, code in [(10, "23514"), (99, "23503")]:
        await a.reject(f"UPDATE sandbox.folder09 SET parent_id = {parent} WHERE id = 10;", code)
    await a(update, "10|20\n20|10\n30|10\n40|∅")
    setup, check = before(s["slots"], "SELECT id,lower")
    await a(setup)
    await a.reject("INSERT INTO sandbox.line_slot VALUES (3,'[2024-05-02,2024-05-03)');", "23P01")
    await a.reject("INSERT INTO sandbox.line_slot VALUES (3,'empty');", "23514")
    await a(check, "1|2024-05-01|2024-05-04\n2|2024-05-04|2024-05-05")
    print("09.03–04: MATCH FULL, отложенный FK, цикл, смежные и пересекающиеся диапазоны")

    await a(s["pack"], "1|old\n2|new")
    setup, repair = before(s["validate"], "UPDATE sandbox.bin")
    await a(setup, "f")
    await a.reject("INSERT INTO sandbox.bin VALUES (3,NULL);", "23514")
    await a.reject("ALTER TABLE sandbox.bin VALIDATE CONSTRAINT has_shelf;", "23514")
    await a(repair, "1|7\n2|4")
    await a(s["duration"], "1|00:01:30")
    setup, end = before(s["sale"], "ROLLBACK;")
    await a(setup)
    await a("INSERT INTO sandbox.buyer VALUES (1,'A'); INSERT INTO sandbox.sale VALUES (1,1);")
    await a("INSERT INTO sandbox.sale_line VALUES (1,1,'x',2,10),(1,2,'x',1,12);")
    await a.reject("INSERT INTO sandbox.sale_line VALUES (1,2,'y',1,15);", "23505")
    await a("SELECT sum(qty*sold_price) FROM sandbox.sale_line;", "32.00")
    await a(end)
    print("09.05–06: смена DEFAULT и типа, NOT VALID до и после исправления, ключ позиции")

    setup, check = before(s["desk"], "SELECT id,open,note FROM sandbox.desk ORDER")
    await a(setup)
    await a.reject("UPDATE sandbox.open_desk SET open=false WHERE id=1;", "44000")
    await a(check, "1|t|смена\n2|f|вечер")
    setup, refresh = before(s["snapshot"], "REFRESH MATERIALIZED VIEW sandbox.by_group;")
    await a(setup)
    await a.reject("SELECT count(*) FROM sandbox.by_group;", "55000")
    await a(refresh, "1|2\n2|1\n1|3\n2|1")
    setup, end = before(s["domain"], "ROLLBACK;")
    await a(setup, "1|100.00|sandbox.discount_pct|numeric")
    await a.reject("SELECT 101::sandbox.discount_pct;", "23514")
    await a(end)
    await a(s["record"], "3|кг|f|t|t\n3|∅|f|f|t\n∅|∅|t|f|t\n∅|∅|t|f|f", ordered=False)
    setup, check = before(s["enum"], "SELECT t.s AS stage")
    await a(setup)
    await a.reject("SELECT s,s::text FROM unnest(enum_range(NULL::sandbox.stage)) t(s) ORDER BY s;", "42702")
    await a(check, "draft|draft\nsent|sent\ndone|done\n{draft,sent,closed}")
    print("09.07–08: CHECK OPTION, снимок до и после REFRESH, домен, составной тип, enum")
