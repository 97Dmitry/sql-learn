"""Build the per-part inventory from reviewed criteria. No student SQL or solutions."""
import json
import runpy
from pathlib import Path

TRAINER = Path(__file__).resolve().parents[1] / "trainer"
DIR = TRAINER / "variants"
offline = runpy.run_path(str(Path(__file__).with_name("offline.py")))
digest = offline["digest"]


def require(ok, message):
    if not ok:
        raise ValueError(f"Проверка на разных данных. {message}")


def load(name):
    path = DIR / name
    require(path.resolve() == path, f"Недопустимый путь {path}")
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=offline["unique_keys"])


def prose(value):
    return isinstance(value, str) and bool(value.strip())


def validate(key, check):
    require(set(check) <= {"label", "steps", "input", "examples", "proof", "equal", "ignoreNames", "events", "clock"}
            and prose(check.get("label")) and isinstance(check.get("steps"), list)
            and len(check["steps"]) == 3, f"{key}: нет трёх наборов")
    for option in ("events", "ignoreNames", "clock"):
        require(type(check.get(option, False)) is bool, f"{key}: {option}")
    change = check.get("input")
    if "examples" in check:
        examples = check["examples"]
        require(not change and isinstance(examples, list) and len(examples) == 2 and
                all(map(prose, examples)) and examples[0] != examples[1], f"{key}: примеры для наборов")
    if change is not None:
        require(isinstance(change, list) and len(change) == 2 and all(map(prose, change))
                and change[0] != change[1], f"{key}: нужны два разных входа")
    for i, variants in enumerate(check["steps"]):
        require(isinstance(variants, list) and (variants or i == 0 and change),
                f"{key}: отсутствует критерий для набора {i}")
        if "proof" in check:
            require(len(check["proof"]) == 3, f"{key}: число наборов отпечатков")
            proof = check["proof"][i]
            if proof is not None:
                require(len(variants) == 1 and len(variants[0].get("bags", [])) == 1
                        and len(proof) == variants[0]["count"] and all(len(h) == 64 and
                        not set(h) - set("abcdef0123456789") for h in proof), f"{key}: отпечатки строк")
        for rule in variants:
            if check.get("clock") or check.get("equal"):
                require(set(rule) == {"columns", "count"} and rule["count"] == 1 and
                        (rule["columns"] == ["tx", "stmt", "observed"] if check.get("clock")
                         else len(set(check["equal"])) >= 2 and all(type(n) is int and
                              0 <= n < len(rule["columns"]) for n in check["equal"])), f"{key}: свойство")
            else:
                offline["validate_rule"](key, rule)


def rows(key, check):
    validate(key, check)
    labels = ["Исходные данные", "Повторы и границы", "Пропуски и пустые таблицы"]
    hints = [
        "Выполни запрос на исходных данных.",
        "В таблицах схемы academy появились новые строки. Повтори запрос и объясни, какие из этих строк повлияли на результат.",
        "В таблицах схемы academy часть строк удалили, а некоторые значения заменили на NULL. Права роли остались прежними. Проверь, как изменился результат.",
    ]
    if check.get("clock"):
        hints[1:] = ["Выполни запрос в новой транзакции. Какие значения изменились?",
                     "Сравни метки времени в новом сеансе. Допустимо ли их совпадение?"]
        labels[1:] = ["Новая транзакция", "Новый сеанс"]
    if check.get("examples"):
        hints[1:] = check["examples"]
    if check.get("events"):
        hints = ["Проверь результат запроса на 200 000 событиях из sandbox.events. Время выполнения измерь на своём стенде.",
                 "Номера счетов и статусы распределены иначе. Суммы повторяются через 1 000 событий.",
                 "В этом наборе события иначе распределены по счетам. Суммы изменились, а заметки отсутствуют у других событий."]
        labels[1:] = ["Повторы сумм", "Другие счета и суммы"]
    if check.get("input"):
        hints[1:] = check["input"]
        hints[0] = ("Для первого запуска оставь данные из условия. Во втором и третьем примерах замени значения в копии запроса."
                    if check["steps"][0] else "Для первого примера выбери данные сам и сравни результат с контрольным запросом. Во втором и третьем примерах данные уже заданы.")
        labels[1:] = ["Второй пример", "Третий пример"]
    rule = check["steps"][1][0]
    criteria = ("Проверь значения и число повторов каждой строки." if check.get("ignoreNames") else
                "Выведи столбец " + rule["columns"][0] + "." if len(rule["columns"]) == 1 else
                "Выведи столбцы " + ", ".join(rule["columns"]) + " в таком порядке.")
    if check.get("clock"):
        criteria += " Проверь типы столбцов и порядок меток времени в пределах сеанса."
    elif check.get("equal"):
        criteria += " В каждой строке сравни значения двух столбцов."
    elif rule.get("keys"):
        columns = [str(i + 1) if check.get("ignoreNames") else rule["columns"][i] for i in rule["keys"]]
        criteria += " Тренажёр проверяет порядок строк по " + ("столбцу " if len(columns) == 1 else "столбцам ") + ", ".join(columns) + "."
    else:
        criteria += " При проверке порядок строк не учитывается."
    inputs = [dict(title=name, instruction=hint, rules=rules)
              for name, hint, rules in zip(labels, hints, check["steps"])]
    if check.get("proof"):
        for item, fingerprints in zip(inputs, check["proof"]):
            if fingerprints:
                item["proof"] = fingerprints
    options = {k: check[k] for k in ("equal", "ignoreNames", "events", "clock") if k in check}
    return dict(kind="rows", label=check["label"], criteria=criteria, inputs=inputs,
                adapt=bool(check.get("input")), **options)


def manual(topic, spec):
    parts = []
    if spec.get("lab"):
        inputs = [dict(title=t, instruction=topic[k]) for t, k in
                  (("Обычный случай", "normal"), ("Граничный случай", "edge"))]
        parts.append(dict(kind="lab", label="Протокол опыта", criteria=spec["lab"], inputs=inputs))
    for n, question in enumerate(spec.get("questions", [])):
        inputs = [dict(title="Самопроверка", instruction=question),
                  dict(title="Контрпример", instruction=topic["counter"])]
        parts.append(dict(kind="reason", label="Обоснование" + (f" {n+1}" if n else ""),
                          criteria=spec.get("note") or topic["question"], inputs=inputs))
    return parts


def compile_plans(modules, init, source, coverage):
    require(set(source) == {"tasks", "topics"}, "проверь структуру критериев")
    inventory = source["tasks"]
    topics = source["topics"]
    lessons = [l for m in modules for l in m["lessons"]]
    require(set(topics) == {l["id"] for l in lessons}, "изменился состав уроков")
    data = digest([init, *((DIR / f"{n}.sql").read_text(encoding="utf-8").strip() for n in (1, 2)),
                   (TRAINER / "src/entities/database/model/events.ts").read_text(encoding="utf-8")])
    tasks = {"warmup": {"id":"warmup"}}
    catalog = {}
    totals = {}
    for lesson in lessons:
        topic = topics[lesson["id"]]
        for practice in lesson["practices"]:
            version = digest([data, practice, topic, lesson["title"]])
            for task in practice["tasks"]:
                key = task["id"]
                require(key not in tasks, f"{key}: повтор задания")
                tasks[key] = task
                catalog[key] = (version, lesson["title"], topic)
    require(set(tasks) == set(inventory), f"изменился список заданий {tasks.keys() ^ inventory.keys()}")
    warmup = (TRAINER / "src/entities/course/model/warmup.ts").read_text(encoding="utf-8")
    catalog["warmup"] = (digest([data, warmup]), "Отбор и сортировка товаров", {})
    locked = {}
    for key, task in tasks.items():
        spec = inventory[key]
        revision, skill, topic = catalog[key]
        require(set(spec) <= {"checks", "lab", "questions", "note", "topic"}, f"{key}: лишнее поле")
        rules = spec.get("checks", [])
        base = [task["check"]] if "check" in task else task.get("parts", [])
        require(len(rules) >= len(base), f"{key}: пропущена часть исходной сверки")
        parts = [rows(key, check) for check in rules]
        for rule, original in zip(rules, base):
            require(rule["steps"][0] == [{k:v for k,v in original.items() if k != "label"}]
                    and rule["label"] == original.get("label", rule["label"]), f"{key}: изменилась исходная сверка")
        context = {**topic, **spec.get("topic", {})}
        require(set(context) <= {"normal", "edge", "question", "counter"} and
                all(map(prose, context.values())), f"{key}: проверь критерии и примеры")
        if "note" in spec:
            require(prose(spec["note"]), f"{key}: пустое пояснение")
        if "lab" in spec:
            require(prose(spec["lab"]) and all(prose(context.get(k)) for k in ("normal", "edge"))
                    and context["normal"] != context["edge"], f"{key}: проверь оба сценария опыта")
        if "questions" in spec:
            require(isinstance(spec["questions"], list) and len(spec["questions"]) > 0
                    and all(map(prose, spec["questions"])) and prose(context.get("counter"))
                    and prose(spec.get("note") or context.get("question")), f"{key}: неполное обоснование")
        if spec.get("note") and (not spec.get("questions") or spec.get("lab") == spec["note"]):
            for part in parts:
                part["criteria"] += " " + spec["note"]
        parts += manual(context, spec)
        require(0 < len(parts) <= 32 and len({p["label"] for p in parts}) == len(parts),
                f"{key}: отсутствуют или повторяются части ответа")
        for part in parts:
            require(all(part.get(k) for k in ("label", "inputs", "criteria"))
                    and all(x["instruction"].strip() for x in part["inputs"]), f"{key}: пустой критерий")
        stamp = digest([revision, spec])
        task["trials"] = dict(skill=skill, parts=parts, version=stamp)
        locked[key] = [stamp, [p["label"] for p in parts]]
        count = totals.setdefault(key.split(".")[0], [0,0,0,0])
        count[0] += 1
        for part in parts:
            count[{"rows":1,"lab":2,"reason":3}[part["kind"]]] += 1
    if coverage is not None:
        changed = [key for key in sorted(locked.keys() | coverage.keys()) if locked.get(key) != coverage.get(key)]
        require(not changed, f"перепроверь наборы данных, условия и критерии заданий {', '.join(changed[:12])}")
    return tasks["warmup"]["trials"], locked, totals


def inventory(modules, init):
    _, locked, _ = compile_plans(modules, init, load("criteria.json"), None)
    pairs = [json.dumps(k) + ": " + json.dumps(v, ensure_ascii=False, separators=(",", ":"))
             for k, v in locked.items()]
    return "{\n  " + ",\n  ".join(pairs) + "\n}"


def attach(modules, init):
    plan, _, totals = compile_plans(modules, init, load("criteria.json"), load("coverage.json"))
    n, rows_count, lab, reasons = [sum(x) for x in zip(*totals.values())]
    print(f"Проверка на разных данных. Заданий с разминкой — {n}, выборок — {rows_count}, "
          f"протоколов — {lab}, обоснований — {reasons}.")
    return plan
