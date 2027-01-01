"""Сверить карту знаний с главами, целями уроков и заданиями публичного курса."""
import json
import re
import runpy
from pathlib import Path

TRAINER = Path(__file__).resolve().parents[1] / "trainer"
DIR = TRAINER / "skills"
digest = runpy.run_path(str(Path(__file__).with_name("offline.py")))["digest"]


def require(ok, message):
    if not ok:
        raise ValueError(f"Карта знаний. {message}")


def load(name):
    def unique(pairs):
        values = {}
        for key, value in pairs:
            require(key not in values, f"{name}: повтор ключа {key}")
            values[key] = value
        return values

    path = DIR / name
    require(path.resolve() == path, f"Недопустимый путь {path}")
    values = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique)
    require(isinstance(values, dict), f"{name}: нужен словарь")
    return values


def check_goals(key, body, marker, headings):
    sections = re.split(rf"^{marker} (.+)$", body, flags=re.M)
    for heading in headings:
        matches = [sections[i + 1] for i in range(1, len(sections), 2) if sections[i] == heading]
        require(len(matches) == 1 and matches[0].split("\n[Краткий конспект]")[0].strip(),
                f"{key}: проверь раздел «{heading}»")


def check_binding(key, binding, earlier, tasks):
    require(isinstance(binding, dict) and set(binding) == {"description", "requires", "tasks", "practice", "control"},
            f"{key}: проверь состав записи")
    text = binding["description"]
    require(isinstance(text, str) and text.strip() and "\n" not in text, f"{key}: нет описания навыка")
    for field in ("requires", "tasks"):
        ids = binding[field]
        require(isinstance(ids, list) and all(isinstance(s, str) for s in ids) and len(ids) == len(set(ids)),
                f"{key}: проверь список {field}")
    # Рёбра ведут только к уже изученным темам. Это исключает и циклы, и ссылки вперёд.
    require(binding["requires"] or not earlier, f"{key}: не указаны предварительные знания")
    for other in binding["requires"]:
        require(other in earlier, f"{key}: навык {other} должен идти раньше")
    for task in binding["tasks"]:
        require(task in tasks, f"{key}: нет задания {task}")
    for field in ("practice", "control"):
        require(binding[field] in binding["tasks"], f"{key}: задание {field} не связано с навыком")
    require(binding["practice"] != binding["control"], f"{key}: нужны два разных задания")


def compile_skills(modules, docs, bindings, warmup, coverage):
    """Связи с заданиями других уроков дополняют собственную разметку каждого урока."""
    tasks = {"warmup"}
    lessons = {}
    for module in modules:
        mid = module["id"]
        require(module["lessons"], f"{mid}: нет уроков")
        check_goals(mid, module["goals"], "###", ["Перед началом", "Темы уроков", "Самопроверка"])
        for lesson in module["lessons"]:
            lid = lesson["id"]
            require(lid.startswith(mid + ".") and lid not in lessons, f"{mid}: проверь номер урока {lid}")
            local = set()
            practices = []
            for p in lesson["practices"]:
                require(p["id"].startswith(lid + ".") and p["tasks"], f"{lid}: проверь практику {p['id']}")
                conditions = []
                for t in p["tasks"]:
                    tid = t["id"]
                    require(tid.startswith(p["id"] + ".") and tid not in tasks, f"{lid}: проверь номер задания {tid}")
                    tasks.add(tid)
                    local.add(tid)
                    conditions.append([tid, t["block"], t["text"]])
                practices.append([p["id"], p["intro"], p["blockIntros"], conditions])
            require(local, f"{lid}: нет заданий")
            lessons[lid] = (module, lesson, local, practices)

    skills = {}
    locked = {}
    linked = set()
    for lid, (module, lesson, local, practices) in lessons.items():
        chapters = lesson["chapters"]
        for path in chapters:
            require(path in docs and docs[path].strip(), f"{lid}: отсутствует {path}")
        topics = [docs[p] for p in chapters if p.endswith("/topics.md")]
        require(len(topics) == 1, f"{lid}: нужна карта понятий")
        check_goals(lid, topics[0], "##", ["Предварительные знания", "Темы урока", "Что нужно уметь после урока"])
        records = []
        for path in chapters:
            # 00 знакомит с уроком, главы с 90 отведены под самопроверку и литературу.
            match = re.search(r"/lecture/(0[1-9]|[1-8][0-9])-", path)
            if not match:
                continue
            key = lid + "." + match[1]
            require(key not in skills, f"{key}: повтор номера главы")
            require(key in bindings, f"{key}: для главы {path} нет навыка")
            title = docs[path].splitlines()[0]
            require(title.startswith("# ") and title[2:].strip(), f"{key}: нет заголовка главы")
            binding = bindings[key]
            check_binding(key, binding, skills, tasks)
            record = dict(id=key, title=title[2:].replace("`", "").strip(), lesson=lid, chapter=path, **binding)
            skills[key] = record
            records.append(record)
            linked.update(record["tasks"])
        require(records, f"{lid}: нет глав с навыками")
        missing = local.difference(t for skill in records for t in skill["tasks"])
        require(not missing, f"{lid}: нет связи с заданиями {sorted(missing)}")
        # Даже если задание отмечено ещё в одном месте, удаление связи требует проверки.
        material = [(p, docs[p]) for p in chapters]
        locked[lid] = digest([module["title"], module["goals"], lesson["title"], material, practices, records])
    require(skills, "нет навыков")
    require("warmup" in linked, "разминка не связана с навыками")
    require(skills.keys() == bindings.keys(), f"нет глав для навыков {sorted(bindings.keys() - skills.keys())}")
    locked["warmup"] = digest(warmup)
    if coverage is not None:
        require(coverage.keys() == locked.keys(), f"изменился состав уроков {sorted(coverage.keys() ^ locked.keys())}")
        changed = [key for key, version in locked.items() if version != coverage[key]]
        require(not changed, f"проверь материалы и связи в {', '.join(changed)} перед обновлением отпечатков")
    return list(skills.values()), locked


def attach(modules, docs, *, inventory=False):
    warmup = (TRAINER / "src/entities/course/model/warmup.ts").read_text(encoding="utf-8")
    skills, locked = compile_skills(modules, docs, load("map.json"), warmup,
                                   None if inventory else load("coverage.json"))
    if inventory:
        return json.dumps(locked, ensure_ascii=False, indent=2)
    print(f"Карта знаний. Навыков — {len(skills)}, связей с заданиями — {sum(len(s['tasks']) for s in skills)}.")
    return skills
