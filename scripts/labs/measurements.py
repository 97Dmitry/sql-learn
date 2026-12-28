"""Наблюдения 11–12. Фиксируем результат и метод измерения, не форму плана и не победителя."""
import json
import time

from . import require
from .storage import before


async def explain(a, query, *, execute=True):
    options = "ANALYZE, BUFFERS, TIMING OFF, " if execute else ""
    _, lines = await a(f"EXPLAIN ({options}FORMAT JSON) {query}", None)
    report, = json.loads("\n".join(lines))
    plan = report["Plan"]
    require(("Actual Rows" in plan) == execute and ("Execution Time" in report) == execute,
            "12.01: разделяйте расчёт и фактический запуск")
    return report


async def heap(a, s):
    _, values = await a(s["toast"], None, count=1)
    name, toast, main, table, indexes, total = values[0].split("|")
    require(name == "events" and toast == "t" and int(main) <= int(table)
            and int(total) == int(table) + int(indexes), f"Размеры sandbox.events: {values}")
    initial, update = before(s["hot"], "UPDATE sandbox.parcels")
    for indexed in (False, True):
        _, start = await a(initial, None)
        if indexed:
            await a("CREATE INDEX parcels_note ON sandbox.parcels(note);")
        _, result = await a(update, None)
        old = start[0].split("|")
        new = result[0].split("|")
        require(old[0] == new[0] == "1" and old[1] != new[1] and old[2] == "утро" and new[2] == "день"
                and result[1] == ("1|0" if indexed else "1|1"), f"11.01: версии и HOT: {start}, {result}")
    print(f"11.01: heap {main}, таблица {table}, индексы {indexes} байт; HOT 1 → 0 при индексе на note")


async def index_examples(a, s):
    # Границы, кратность и состав проверяются отдельно от выбранного пути доступа.
    for key, counts in [("time_key", [12]), ("prefix", [10]), ("partial", [8, 24]), ("brin", [1])]:
        create, rest = before(s[key], "EXPLAIN")
        plans, rollback = before(rest, "ROLLBACK;")
        # В 11.03 EXPLAIN и SELECT начинаются на одной строке.
        queries = [item[item.index("SELECT "):] for item in plans.split("\nEXPLAIN")]
        require(len(queries) == len(counts), f"Число запросов изменилось: {key}")
        expected = []
        for query, n in zip(queries, counts):
            _, result = await a(query, None, count=n)
            expected.append("\n".join(result))
        await a(create)
        await a(plans, None)
        for query, rows in zip(queries, expected):
            await a(query, rows, ordered=key != "prefix")
        if key == "brin":
            require(expected == ["60"], "11.04: границы часового диапазона")
        await a(rollback)
    for key in ("gist", "gin"):
        setup, rollback = before(s[key], "ROLLBACK;")
        await a(setup, None)
        if key == "gist":
            await a("SELECT id FROM sandbox.sites ORDER BY p <-> point(0,0) FETCH FIRST 1 ROW WITH TIES;",
                    "1\n2", ordered=False)
        else:
            await a("SELECT id FROM sandbox.notes WHERE to_tsvector('english',coalesce(body,'')) "
                    "@@ plainto_tsquery('english','lamps') ORDER BY id;", "1\n2")
        await a(rollback)
    _, rows = await a(s["index_stats"], None)
    require(len(rows) > 17 and all(len(row.split("|")) == 12 for row in rows[:-1]),
            "11.06: ожидаются сведения об индексах и отметка сброса")
    print("11.02–06: B-tree, префикс, частичный индекс, GiST с ничьей, BRIN, GIN и счётчики")


async def plans(a, s):
    for name, n in (("estimate", 2), ("join_plan", 7), ("scans", 3)):
        await a(s[name], None)
        _, query = before(s[name], "SELECT ")
        estimate = await explain(a, query, execute=False)
        actual = await explain(a, query)
        require(estimate["Plan"]["Plan Rows"] > 0 and actual["Plan"]["Actual Rows"] == n,
                f"12.01–03: проверьте число строк {name}")
    await a(s["generic"], None)
    _, query = before(s["generic"], "SELECT ")
    await a("PREPARE orders12(bigint) AS " + query)
    await a("EXECUTE orders12(1);", None, count=5)
    await a("EXECUTE orders12(3);", count=0)
    await a("SELECT generic_plans+custom_plans FROM pg_prepared_statements WHERE name='orders12';", "2")
    await a("DEALLOCATE orders12;")
    print("12.01–04: оценки и фактические строки, общий план и два значения параметра")

    setup, finish = before(s["mcv"], "ROLLBACK;")
    predicate = "SELECT event_id FROM sandbox.events WHERE state='ok' AND channel='web';"
    base = await explain(a, predicate, execute=False)
    await a(setup, None)
    await a("""SELECT 'm'=ANY(kinds) AND cardinality(most_common_freqs)=3
                   AND most_common_freqs[1] > most_common_base_freqs[1]
               FROM pg_stats_ext WHERE schemaname='sandbox' AND statistics_name='events_pair';""", "t")
    with_mcv = await explain(a, predicate)
    require(with_mcv["Plan"]["Actual Rows"] == 160000, "12.05: проверьте корреляцию полей")
    await a(finish)
    await a("SELECT count(*) FROM pg_statistic_ext WHERE stxnamespace='sandbox'::regnamespace;", "0")
    _, initial = await a("SHOW work_mem;", None)
    sort, rollback = before(s["sort_memory"], "ROLLBACK;")
    _, plan = await a(sort, None)
    await a("SHOW work_mem;", "1MB")
    await a(rollback)
    await a("SHOW work_mem;", initial[0])
    methods = [line.strip() for line in plan if "Sort Method:" in line]
    print(f"12.05: оценки без/с MCV {base['Plan']['Plan Rows']}/{with_mcv['Plan']['Plan Rows']}, "
          f"факт 160000; work_mem возвращён к {initial[0]}; {methods}")


async def series(a, label, query):
    """Две проверенные копии; A — исходный PK, B — с дополнительным индексом."""
    queries = {"A": query.replace("sandbox.events", "sandbox.events_base"), "B": query}
    # Проекция и типы столбцов одинаковы по построению. Сравниваем и порядок, и кратности.
    _, expected = await a(queries["A"], None)
    require(expected, f"Пустой вход: {label}")
    await a(queries["B"], "\n".join(expected))
    await a(f"""WITH l AS ({queries['A'].removesuffix(';')}), r AS ({query.removesuffix(';')})
                SELECT (SELECT count(*) FROM (TABLE l EXCEPT ALL TABLE r) x),
                       (SELECT count(*) FROM (TABLE r EXCEPT ALL TABLE l) y);""", "0|0")
    for q in queries.values():
        await explain(a, q, execute=False)
        await explain(a, q)  # отдельный прогрев
    samples = {"A": [], "B": []}
    for order in ("AB", "BA", "AB", "BA", "AB"):
        for side in order:
            report = await explain(a, queries[side])
            root = report["Plan"]
            require(root["Actual Rows"] == len(expected) and root["Actual Loops"] == 1,
                    f"Изменился выход {label}")
            samples[side].append(report)
    medians = []
    for side, observations in samples.items():
        times = [x["Execution Time"] for x in observations]
        planning = [x["Planning Time"] for x in observations]
        roots = [x["Plan"] for x in observations]
        hits = [x["Shared Hit Blocks"] for x in roots]
        reads = [x["Shared Read Blocks"] for x in roots]
        nodes = [r["Plans"][0] if r["Node Type"] == "Limit" else r for r in roots]
        steps = sorted({n["Node Type"] for n in nodes})
        fetches = [n.get("Heap Fetches", "—") for n in nodes]
        median = sorted(times)[2]
        medians.append(median)
        print(f"  {label} {side}: Execution Time (мс) {times}, медиана {median}, "
              f"диапазон {min(times)}–{max(times)}, Planning Time (мс) {planning}; "
              f"корень: {len(expected)} строк × 1, hit {hits}, read {reads}; "
              f"узел под Limit или корень: {steps}, Heap Fetches {fetches}")
    print("  Выигрыш A − B по парам (мс):", [
        round(l["Execution Time"] - r["Execution Time"], 3) for l, r in zip(samples["A"], samples["B"])
    ])
    return medians


async def benchmark(a, s):
    _, settings = await a("""SELECT current_setting('server_version'), current_setting('TimeZone'),
        current_setting('work_mem'), current_setting('shared_buffers'), current_setting('random_page_cost'),
        current_setting('max_parallel_workers_per_gather');""", None, count=1)
    print("12.06: версия|зона|work_mem|shared_buffers|random_page_cost|max_parallel_workers_per_gather:",
          settings[0])
    create, rest = before(s["covering"], "EXPLAIN")
    plans, rollback = before(rest, "ROLLBACK;")
    _, recent = before(plans, "SELECT ")
    start = time.monotonic()
    await a(create)
    build_ms = (time.monotonic() - start) * 1000
    _, size = await a("SELECT pg_relation_size('sandbox.events_recent');", None)
    require(int(size[0]) > 0, "11.02: пустой файл индекса")
    await a(plans, None)
    print(f"11.02/12.06: построение с BEGIN и обменом с клиентом {build_ms:.1f} мс, "
          f"{size[0]} байт; пары AB BA AB BA AB")
    base, improved = await series(a, "последние", recent)
    control = []
    for state in ("failed", "ok"):
        control.append(await series(a, state, f"SELECT count(*) FROM sandbox.events WHERE state='{state}';"))
    passed = (base > 0 and improved <= base * .85
              and all(x > 0 and y <= x * 1.05 for x, y in control))
    print("12.06: критерий −15% на основной, не более +5% на каждой контрольной:",
          "выполнен" if passed else "не подтверждён")
    await a(rollback)
    await a("SELECT to_regclass('sandbox.events_recent') IS NULL;", "t")


async def run(a, s):
    await heap(a, s)
    await index_examples(a, s)
    await plans(a, s)
    await benchmark(a, s)
