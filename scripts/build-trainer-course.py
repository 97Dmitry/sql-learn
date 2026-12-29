#!/usr/bin/env python3
"""Собрать публичный набор курса без истории обучения и SQL-ответов."""

import argparse
import hashlib
import json
import os
import re
import runpy
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT / "course"
TRAINER = ROOT / "trainer"
SCHEMA = TRAINER / "schema.json"
OUT = TRAINER / "public" / "bundle"
INIT_FILES = (
    "00-roles.sql", "01-schema.sql", "02-seed.sql", "03-schema-enrichment.sql",
    "04-seed-enrichment.sql", "05-privileges.sql", "06-seed-coverage.sql",
)
parse = runpy.run_path(str(ROOT / "scripts/gen-submission.py"))["parse"]


def read(p: Path) -> str:
    if p.resolve() != p or not p.is_relative_to(ROOT):
        raise ValueError(f"небезопасный путь: {p}")
    return p.read_text(encoding="utf-8").strip()


def check_target(p: Path):
    if p.resolve() != p or p.is_symlink() or (p.exists() and (not p.is_file() or p.stat().st_nlink != 1)):
        raise ValueError(f"небезопасное место записи: {p}")


def package_lab(init_files):
    """Отдельная лаборатория Compose с собственным постоянным томом."""
    archive = OUT / "sql-learn-lab.zip"
    check_target(archive)
    guide = read(COURSE / "labs/README.md").split("\n[Программа]")[0]
    extras = ["infra/lab.compose.yml", "scripts/lab-session.sh", "scripts/check-lab-data.sql"]
    for path in extras:
        guide = guide.replace("../../" + path, path)
    entries = {"README.md": guide, **{path: read(ROOT / path) for path in extras},
               **{key(p): read(p) for p in init_files}}
    with zipfile.ZipFile(archive, "w") as out:
        for name, text in sorted(entries.items()):
            info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = (0o100755 if name.endswith(".sh") else 0o100644) << 16
            out.writestr(info, text.rstrip() + "\n", compress_type=zipfile.ZIP_DEFLATED)


def key(p: Path) -> str:
    return p.relative_to(ROOT).as_posix()


def describe_schema() -> dict:
    """Вызывается только по явному флагу; обычная сборка от Docker не зависит."""
    psql = ["docker", "exec", "-i", "-e",
            "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=10s",
            os.environ.get("COURSE_CONTAINER", "sql-learn-postgres"),
            "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "sql_student", "-d", "sql_learn"]

    def fetch(query):
        return subprocess.check_output(psql, input=query, text=True, encoding="utf-8")

    tables = json.loads(fetch(read(ROOT / "scripts/trainer-schema.sql")))
    if not tables or not all(re.fullmatch(r"[a-z][a-z_0-9]*", t) for t in tables):
        raise ValueError("неожиданные имена таблиц")
    counts = fetch("\n".join(f'SELECT count(*) FROM academy."{t}";' for t in tables))
    return [{"name": table, "columns": cols, "count": int(n)}
            for (table, cols), n in zip(tables.items(), counts.splitlines(), strict=True)]


def section(md: str, heading: str) -> str:
    m = re.search(r"^## " + re.escape(heading) + r"\s*\n(.*?)(?=^## |\Z)", md, re.M | re.S)
    return m[1].strip() if m else ""


def check_help(modules, docs):
    """F1 должен приводить к разделу, где действительно встречается термин."""
    paths = {}
    for module in modules:
        for lesson in module["lessons"]:
            for path in lesson["chapters"]:
                if match := re.search(r"/lecture/(\d{2})-", path):
                    paths[lesson["id"] + "." + match[1]] = path
    seen = set()
    for ref, terms in json.loads(read(TRAINER / "src/entities/database/model/sqlHelp.json")):
        if ref not in paths or not terms:
            raise ValueError(f"F1: неизвестная или пустая глава {ref}")
        body = docs[paths[ref]].split("[Оглавление]")[0].lower()
        for word in terms.split(" "):
            if word in seen or not re.fullmatch(r"[a-z][a-z_0-9]*", word):
                raise ValueError(f"F1: повтор или недопустимый термин: {word!r}")
            seen.add(word)
            pattern = r"(?<![a-z_0-9])" + word.replace("_", r"[\s_]+") + r"(?![a-z_0-9])"
            if not re.search(pattern, body):
                raise ValueError(f"F1: {word} не упоминается в {paths[ref]}")
    if not seen:
        raise ValueError("F1: нет указателя")
    print(f"F1: проверено терминов: {len(seen)}.")


def validate_rule(k, rule, *, part=False):
    columns, keys = rule["columns"], rule.get("keys")
    expected = {"columns", "bags", "count"} | ({"keys", "order"} if keys else set())
    if part:
        expected.add("label")
    hashes = [*rule["bags"], *([rule["order"]] if keys else [])]
    if (set(rule) != expected or not columns or not rule["bags"] or not 0 <= rule["count"] <= 500
            or not all(re.fullmatch("[a-z][a-z0-9_]*", col) for col in columns)
            or not all(re.fullmatch("[a-f0-9]{64}", value) for value in hashes)
            or any(type(i) is not int or i < 0 or i >= len(columns) for i in keys or [])):
        raise ValueError(f"Локальная сверка: неверный контракт {k}")


def add_offline_checks(modules, init, policy):
    """Tie approved result fingerprints to the exact exercises and dataset."""
    manifest = json.loads(read(TRAINER / "offline.json"))
    rules = manifest["checks"]
    tasks = {t["id"]: (p, t) for m in modules for l in m["lessons"]
             for p in l["practices"] for t in p["tasks"]}
    digest = lambda text: hashlib.sha256(text.encode("utf-8")).hexdigest()
    def context(k):
        practice, task = tasks[k]
        block = task["block"]
        return [k, practice["intro"], block, practice["blockIntros"].get(block, ""), task["text"]]

    texts = [context(k) for k in sorted(rules)]
    if (not rules or manifest["init"] != digest(init) or
            manifest["tasks"] != digest(json.dumps(texts, ensure_ascii=False, separators=(",", ":")))):
        raise ValueError("Изменилось условие или набор данных. Перепроверьте контрольные результаты offline.json.")
    # A task with several independent outputs must never run the full draft as
    # a single answer. Bind each label (including its cutoff) to the policy.
    parts = manifest["parts"]
    if not parts or set(parts) & set(rules) or not set(parts) <= set(tasks):
        raise ValueError("Проверьте привязку выдач в offline.json.")
    project = []
    for k, group in sorted(parts.items()):
        labels = [rule["label"] for rule in group]
        if not labels or not all(label.strip() for label in labels) or len(set(labels)) != len(labels):
            raise ValueError(f"Проверьте названия выдач {k} в offline.json.")
        for rule in group:
            validate_rule(k, rule, part=True)
        project.append([*context(k), labels])
    if manifest["policy"] != digest(json.dumps([policy, project], ensure_ascii=False, separators=(",", ":"))):
        raise ValueError("Изменились правила итоговой работы или выдачи. Перепроверьте offline.json.")
    for k, rule in rules.items():
        validate_rule(k, rule)
        tasks[k][1]["check"] = rule
    for k, group in parts.items():
        tasks[k][1]["parts"] = group
    print(f"Локальная сверка: {len(rules)} заданий и {sum(map(len, parts.values()))} выдач проекта.")


def practice(path: Path, lesson: str) -> dict:
    source = read(path)
    if re.search(r"(?m)^\s*-\s+\[[xX]\]", source):
        raise ValueError(f"в практике есть личные отметки: {key(path)}")
    data = parse(source)
    prefix = f"{lesson}.{path.stem[-2:]}"
    block = ""
    tasks = []
    for kind, value in data["items"]:
        if kind == "block":
            block = value
        else:
            number, text = value
            tasks.append({"id": f"{prefix}.{int(number):02}", "number": int(number),
                          "block": block, "text": text})
    return {"id": prefix, "path": key(path), "intro": data["intro"],
            "blockIntros": data["blockIntros"], "tasks": tasks}


def bundle():
    docs, modules = {}, []

    def document(p, text=None):
        content = read(p) if text is None else text
        docs[key(p)] = content
        return key(p)

    for module in sorted(COURSE.glob("module-[0-9][0-9]")):
        mid = module.name[-2:]
        overview = read(module / "README.md")
        title = overview.splitlines()[0].split(". ", 1)[1]
        lessons = []
        for directory in sorted(module.glob("lesson-[0-9][0-9]-*")):
            lid = f"{mid}.{directory.name[7:9]}"
            lecture = directory / "lecture"
            heading = read(lecture / "README.md").splitlines()[0]
            name = re.sub(r"^# (?:Урок )?(?:\d{2}\.)?\d{2}\. ", "", heading)
            chapters = [document(p) for p in sorted(lecture.glob("[0-9][0-9]-*.md"))]
            chapters.append(document(directory / "summary.md"))
            chapters.append(document(directory / "topics.md"))
            # В историческом 01.02 первая постановка имеет задокументированные дефекты.
            practices = [practice(p, lid) for p in sorted(
                (directory / "practices").glob("practice-[0-9][0-9].md")
            ) if (lid, p.name) != ("01.02", "practice-01.md")]
            if not chapters or not practices:
                raise ValueError(f"неполный урок {lid}")
            lessons.append({"id": lid, "title": name, "path": key(lecture / "README.md"),
                            "chapters": chapters, "practices": practices})
        start = "Назначение модуля" if mid == "01" else "Перед началом"
        goals = [(start, section(overview, start)),
                 ("Обязательные понятия", section(overview, "Обязательные понятия модуля")),
                 ("Переход", section(overview, "Выход из модуля").split("\n\n")[0])]
        if any(not text or "progress.md" in text for _, text in goals):
            raise ValueError(f"проверь карту целей и перехода модуля {mid}")
        modules.append({"id": mid, "title": title, "path": key(module / "README.md"),
                        "goals": "\n\n".join(f"### {k}\n\n{v}" for k, v in goals),
                        "lessons": lessons})
    check_help(modules, docs)
    cards = [document(p) for p in sorted((COURSE / "reference").glob("*.md"))
             if p.name != "README.md"]
    guides = [document(COURSE / name) for name in (
        "reference-index.md", "labs/README.md", "labs/infrastructure.md",
        "review-rubric.md", "reference-library.md",
    )]
    guides.append(document(COURSE / "progression-policy.md"))
    guides.append(document(ROOT / "infra/README.md"))
    guides.append(document(ROOT / "db/README.md"))
    guides.append(document(ROOT / "scripts/check-lab-data.sql",
                           "# Проверка набора событий\n\n```sql\n"
                           + read(ROOT / "scripts/check-lab-data.sql") + "\n```"))
    # Эти файлы будут исполнены при старте встроенной БД. Случайный SQL из
    # рабочего каталога не должен ни попасть в сборку, ни запуститься.
    files = [ROOT / "db/init" / name for name in INIT_FILES]
    if sorted((ROOT / "db/init").glob("*.sql")) != files:
        raise ValueError("Изменился состав db/init: проверьте сценарии и обновите INIT_FILES.")
    init = "\n\n".join(read(p) for p in files) + "\n"
    add_offline_checks(modules, init, docs["course/module-15/lesson-08-capstone/lecture/01-policy.md"])
    for p in [*files, ROOT / "infra/verify.compose.yml", ROOT / "infra/lab.compose.yml", ROOT / "docker-compose.yml",
              ROOT / "scripts/lab-session.sh", ROOT / "scripts/lecture-examples.sha256"]:
        document(p, f"# {key(p)}\n\n```{p.suffix[1:]}\n{read(p)}\n```")
    data = {"modules": modules, "docs": docs, "cards": cards, "guides": guides,
            "tables": json.loads(read(SCHEMA))}
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    if re.search(r"(?:/reviews/|/submissions/|/progress\.md|feedback\.md|Статус попытки:|Статус: \d+/100)", text):
        raise ValueError("в учебный набор попала ссылка на личный материал")
    check_target(OUT / "course.json")
    check_target(OUT / "init.sql")
    dist = TRAINER / "cmd/sql-learn/web/dist"
    if dist.resolve() != dist:
        raise ValueError(f"небезопасное место сборки Vite: {dist}")
    OUT.mkdir(parents=True, exist_ok=True)
    package_lab(files)
    (OUT / "course.json").write_text(text, encoding="utf-8")
    (OUT / "init.sql").write_text(init, encoding="utf-8")
    lessons = [lesson for module in modules for lesson in module["lessons"]]
    total = sum(len(p["tasks"]) for l in lessons for p in l["practices"])
    print(f"Тренажёр: {len(modules)} модулей, {len(lessons)} уроков, {total} заданий, "
          f"{len(cards)} карточек, {len(data['tables'])} таблиц.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh-schema", action="store_true")
    mode.add_argument("--check-schema", action="store_true")
    args = parser.parse_args()
    if args.refresh_schema:
        check_target(SCHEMA)
        snapshot = json.dumps(describe_schema(), ensure_ascii=False, indent=2)
        SCHEMA.write_text(snapshot + "\n", encoding="utf-8")
    elif args.check_schema:
        if json.loads(read(SCHEMA)) != describe_schema():
            raise SystemExit("Схема или число строк изменились. Проверьте trainer/schema.json.")
        print("Схема тренажёра совпадает с academy.")
    if not args.check_schema:
        bundle()
