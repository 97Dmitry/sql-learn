"""Собрать проекты из Markdown и сверить маршруты с текущей картой знаний."""

import re
from decimal import Decimal
from pathlib import Path


DIR = Path(__file__).resolve().parents[1] / "course" / "projects"

# Названия направлений и обязательные результаты проверяем независимо
# от самих материалов. Порядок этапов задаёт начальный маршрут ученика.
PROJECTS = {
    "sales": ("Аналитика магазина", "local",
              "lines labels joins hierarchy totals pages", "orders units revenue"),
    "finance": ("Финансовая отчётность", "local",
                "cutoff registry ledger compare release", "orders currencies compensation"),
    "retention": ("Удержание покупателей", "local",
                  "calendar first activity grid windows patterns", "cohort rate"),
    "booking": ("Бронирование", "sessions",
                "capacity rules references migration requests race", "occupied excess duplicates"),
    "slow-report": ("Диагностика медленного отчёта", "postgres",
                    "baseline path search estimates variants series", "time rows blocks"),
    "locks": ("Расследование блокировок", "sessions",
              "access snapshots waits cycle response", "duration blocked"),
    "scale": ("Оптимизация базы на миллионах строк", "postgres",
              "generator storage indexes workload service partitions recovery upgrade", "read write indexes results"),
    "coupons": ("Доставка событий о выдаче купона", "sessions",
                "message write send receive replay failover", "missing repeats applied"),
}

# В комментарии под заголовком этапа после его ключа перечислены
# необязательные ссылки на лабораторные материалы, затем точные ID навыков.
LABS = {"+events": "scripts/check-lab-data.sql", "+infra": "course/labs/infrastructure.md"}
SECTIONS = ("Задача", "Исходные данные", "Результат", "Этапы", "Показатели", "Разбор ошибки", "Защита")
METRIC = ("Контроль", "Признак ошибки", "Опыт", "Верный ответ", "Ошибочный ответ")


def require(ok, message):
    if not ok:
        raise ValueError(f"Проекты. {message}")


def split(key, text, regex, headings):
    parts = re.split(regex, text, flags=re.M)
    require(parts[1::2] == list(headings), f"{key}. Проверь разделы «{'», «'.join(headings)}»")
    values = [value.strip() for value in parts[::2]]
    require(all(values), f"{key}. Заполни все разделы")
    return values


def items(pid, text, ids):
    headers = re.split(r"^### (.+)\n<!-- ([a-z-]+)([^\n]*?) -->$", text, flags=re.M)
    require(not headers[0].strip() and headers[2::4] == ids.split(),
            f"{pid}. Проверь состав и порядок этапов или показателей — {ids}")
    seen = set()
    for i in range(1, len(headers), 4):
        title, key, links, contents = headers[i:i + 4]
        path = f"{pid}/{key}"
        require(title.strip() and title.strip() not in seen and contents.strip(), f"{path}. Проверь название и текст")
        seen.add(title.strip())
        yield path, dict(id=key, title=title.strip()), links.split(), contents.strip()


def answer_value(path, text):
    # Запятая, точка и варианты знака минус не меняют числовой ответ.
    match = re.fullmatch(r"([−-]?[0-9]+(?:[.,][0-9]+)?) (?:%|[А-Яа-яЁёA-Za-z]+)", text)
    require(match, f"{path}. Укажи число и единицу измерения")
    return Decimal(match[1].replace("−", "-").replace(",", "."))


def parse(pid, text):
    title, environment, stages, metrics = PROJECTS[pid]
    header, brief, data, result, steps, measures, error, defense = split(pid, text, r"^## (.+)$", SECTIONS)
    require(header == f"# {title}", f"{pid}. Ожидается заголовок «{title}»")
    criteria = [line.removeprefix("- ").strip() for line in defense.splitlines()]
    require(len(criteria) >= 3 and len(set(criteria)) == len(criteria) and
            all(line.startswith("- ") for line in defense.splitlines()) and all(criteria),
            f"{pid}. Нужны разные критерии защиты")
    project = dict(id=pid, title=title, environment=environment, waiting_graph=pid == "locks", brief=brief, data=data,
                   deliverable=result, stages=[], metrics=[], mistake=error, defense=criteria)
    for path, stage, links, body in items(pid, steps, stages):
        labs = [] if environment == "local" else ["course/labs/README.md"]
        while links and links[0] in LABS:
            page = LABS[links.pop(0)]
            require(labs and page not in labs, f"{path}. Проверь ссылку на лабораторию")
            labs.append(page)
        require(links and len(links) == len(set(links)), f"{path}. Проверь связи с навыками")
        task, check = split(path, body, r"^\*\*(.+?)\.\*\* ", ["Проверка"])
        stage.update(task=task, check=check, skills=links, labs=labs)
        project["stages"].append(stage)
    for path, metric, links, body in items(pid, measures, metrics):
        require(not links, f"{path}. Навыки указывают у этапов")
        method, control, symptom, trial, expected, wrong = split(path, body, r"^\*\*(.+?)\.\*\* ", METRIC)
        require(len({method, control, symptom, trial, expected, wrong}) == 6 and
                answer_value(path, expected) != answer_value(path, wrong),
                f"{path}. Проверь способ расчёта, пример и оба ответа")
        metric.update(method=method, control=control, error=symptom,
                      sample=dict(input=trial, expected=expected, incorrect=wrong))
        project["metrics"].append(metric)
    return project


def sources():
    result = {}
    for p in sorted(DIR.glob("*.md")):
        require(p.resolve() == p and p.is_file(), f"Недопустимый путь {p}")
        result[p.stem] = p.read_text(encoding="utf-8")
    guide = result.pop("README", "")
    require(PROJECTS.keys() == result.keys(), "Проверь список направлений в course/projects")
    for pid, (title, *_) in PROJECTS.items():
        require(f"[{title}]({pid}.md)" in guide, f"В оглавлении нет проекта «{title}»")
    return result


def compile_projects(modules, docs, skills, texts):
    require(PROJECTS.keys() == texts.keys(), "Изменился состав проектов")
    catalog = {s["id"]: s for s in skills}
    require(len(catalog) == len(skills), "Повтор навыка в каталоге")
    lessons = {lesson["id"]: (m["id"], lesson) for m in modules for lesson in m["lessons"]}
    tasks = {t["id"] for _, lesson in lessons.values() for p in lesson["practices"] for t in p["tasks"]}
    tasks.add("warmup")
    covered, seen, projects = set(), set(), []
    for pid in PROJECTS:
        project = parse(pid, texts[pid])
        for stage in project["stages"]:
            path = pid + "/" + stage["id"]
            materials, exercises = [], []
            for key in stage["skills"]:
                require(key in catalog, f"{path}. Нет навыка {key}")
                skill = catalog[key]
                lid, chapter, task = (skill[field] for field in ("lesson", "chapter", "practice"))
                require(lid in lessons and chapter in lessons[lid][1]["chapters"],
                        f"{path}. Проверь главу для навыка {key}")
                require(task in tasks and task in skill["tasks"], f"{path}. Нет задания {task} для навыка {key}")
                covered.add(key)
                seen.add(lessons[lid][0])
                materials.append(chapter)
                exercises.append(task)
            for page in [*materials, *stage["labs"]]:
                require(docs.get(page, "").strip(), f"{path}. Нет материала {page}")
            stage.update(materials=list(dict.fromkeys(materials)), exercises=list(dict.fromkeys(exercises)))
        projects.append(project)
    require(covered == catalog.keys(), f"Навыки без проекта — {sorted(catalog.keys() - covered)}")
    mids = {m["id"] for m in modules}
    require(seen == mids, f"Модули без проекта — {sorted(mids - seen)}")
    return projects


def attach(modules, docs, skills):
    projects = compile_projects(modules, docs, skills, sources())
    print(f"Проектов — {len(projects)}, этапов — {sum(len(p['stages']) for p in projects)}, "
          f"показателей — {sum(len(p['metrics']) for p in projects)}, навыков — {len(skills)}.")
    return projects
