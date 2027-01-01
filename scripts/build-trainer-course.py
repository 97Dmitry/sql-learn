#!/usr/bin/env python3
"""Собрать публичный набор курса без истории обучения и SQL-ответов."""

import argparse
import contextlib
import json
import os
import posixpath
import re
import runpy
import subprocess
import sys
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
attach = runpy.run_path(str(ROOT / "scripts/offline.py"))["attach"]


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
    extras = ["infra/lab.compose.yml", "scripts/lab-session.sh", "scripts/lab-protocol.sql", "scripts/check-lab-data.sql"]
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
        # Chapters can have navigation both above and below the material.
        # A term in the title of an adjacent chapter is not coverage here.
        body = "\n".join(line for line in docs[paths[ref]].splitlines()
                         if not line.startswith(("[Оглавление]", "[← Оглавление лекции]"))).lower()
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


def lesson_hint(path: str, topics: str) -> str:
    """В редакторе подсказка выводится как обычный текст, без Markdown."""
    match = re.match(r"^# .+\n\n> (\S[^\n]*)\n\n", topics)
    if not match or re.search(r"[`*]|!\[|\]\(|<\w|^[-#>]\s|~~|__|\s$", match[1]):
        raise ValueError(f"{path}: после заголовка нужна однострочная подсказка без разметки")
    return match[1]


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


def check_reader_links(modules, docs):
    """Проверить относительные ссылки по составу тренажёра, а не всего репозитория."""
    links = runpy.run_path(str(ROOT / "scripts/check-links.py"))
    # В оглавлениях приложения нет заголовков исходного README.
    screens = {"course/00-overview.md", "course/reference/README.md"}
    texts = docs.copy()
    for module in modules:
        screens.add(module["path"])
        texts[module["path"]] = module["goals"]
        for lesson in module["lessons"]:
            screens.add(lesson["path"])
            for practice in lesson["practices"]:
                parts = [practice["intro"]]
                block = None
                for task in practice["tasks"]:
                    if block != task["block"]:
                        block = task["block"]
                        parts.extend([f"## {block}", practice["blockIntros"].get(block, "")])
                    parts.append(task["text"])
                texts[practice["path"]] = "\n\n".join(parts)
    anchors = {}
    for path, body in texts.items():
        for href in links["LINK_RE"].findall(links["strip_code_fences"](body)):
            if href.startswith(("https://", "http://")):
                continue
            name, _, anchor = href.partition("#")
            target = posixpath.normpath(posixpath.join(posixpath.dirname(path), name)) if name else path
            if target in screens and not anchor:
                continue
            if target in texts and target not in screens:
                if not anchor:
                    continue
                if target not in anchors:
                    anchors[target] = links["anchors_in"](texts[target])
                if anchor in anchors[target]:
                    continue
            raise ValueError(f"{path}: ссылка не открывается в тренажёре: {href}")


def bundle(*, check_only=False, preview=None, inventory=False, skill_inventory=False):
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
            topics = document(directory / "topics.md")
            chapters.append(topics)
            hint = lesson_hint(topics, docs[topics])
            practices = [practice(p, lid) for p in sorted(
                (directory / "practices").glob("practice-[0-9][0-9].md")
            )]
            if not chapters or not practices:
                raise ValueError(f"неполный урок {lid}")
            lessons.append({"id": lid, "title": name, "path": key(lecture / "README.md"),
                            "chapters": chapters, "hint": hint, "practices": practices})
        goals = [("Перед началом", section(overview, "Перед началом")),
                 ("Темы уроков", section(overview, "Обязательные понятия модуля")),
                 ("Самопроверка", section(overview, "Самопроверка").split("\n\n")[0])]
        if any(not text or "progress.md" in text for _, text in goals):
            raise ValueError(f"проверь введение, темы и самопроверку модуля {mid}")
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
    # Вторая часть этих руководств описывает работу с исходниками и проверки курса.
    for path in (ROOT / "docs/local-setup.md", ROOT / "db/README.md"):
        guide, _ = read(path).split("\n<!-- end:trainer -->")
        guides.append(document(path, guide.rstrip()))
    guides.append(document(ROOT / "scripts/check-lab-data.sql",
                           "# Проверка набора событий\n\n```sql\n"
                           + read(ROOT / "scripts/check-lab-data.sql") + "\n```"))
    # Эти файлы будут исполнены при старте встроенной БД. Случайный SQL из
    # рабочего каталога не должен ни попасть в сборку, ни запуститься.
    files = [ROOT / "db/init" / name for name in INIT_FILES]
    if sorted((ROOT / "db/init").glob("*.sql")) != files:
        raise ValueError("Изменился состав db/init: проверьте сценарии и обновите INIT_FILES.")
    init = "\n\n".join(read(p) for p in files) + "\n"
    practices = [p for m in modules for lesson in m["lessons"] for p in lesson["practices"]]
    attach(practices, init, docs["course/module-15/lesson-08-capstone/lecture/01-policy.md"],
           read(TRAINER / "offline.json"), preview=preview)
    if preview is not None:
        return
    variants = runpy.run_path(str(ROOT / "scripts/variants.py"))
    if inventory:
        return variants["inventory"](modules, init)
    warmup_plan = variants["attach"](modules, init)
    skills = runpy.run_path(str(ROOT / "scripts/skills.py"))["attach"](modules, docs, inventory=skill_inventory)
    if skill_inventory:
        return skills
    for p in [*files, ROOT / "infra/verify.compose.yml", ROOT / "infra/lab.compose.yml", ROOT / "docker-compose.yml",
              ROOT / "scripts/lab-session.sh", ROOT / "scripts/lecture-examples.sha256"]:
        document(p, f"# {key(p)}\n\n```{p.suffix[1:]}\n{read(p)}\n```")
    projects = runpy.run_path(str(ROOT / "scripts/projects.py"))["attach"](modules, docs, skills)
    check_reader_links(modules, docs)
    if check_only:
        return
    data = {"modules": modules, "skills": skills, "projects": projects, "warmupPlan": warmup_plan, "docs": docs,
            "cards": cards, "guides": guides, "tables": json.loads(read(SCHEMA))}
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
    for number in (1, 2):
        target = OUT / f"case-{number}.sql"
        check_target(target)
        target.write_text(read(TRAINER / f"variants/{number}.sql"), encoding="utf-8")
    lessons = [lesson for module in modules for lesson in module["lessons"]]
    total = sum(len(p["tasks"]) for l in lessons for p in l["practices"])
    print(f"Тренажёр: модулей — {len(modules)}, уроков — {len(lessons)}, заданий — {total}, "
          f"карточек — {len(cards)}, таблиц — {len(data['tables'])}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--refresh-schema", action="store_true")
    mode.add_argument("--check-schema", action="store_true")
    mode.add_argument("--trial-inventory", action="store_true",
                      help="показать состав проверок по частям без обновления манифеста")
    mode.add_argument("--skill-inventory", action="store_true",
                      help="показать отпечатки материалов и связей карты знаний без записи файлов")
    mode.add_argument("--offline-digest", metavar="NN.NN.NN",
                      help="показать отпечаток одной проверенной практики без записи файлов")
    args = parser.parse_args()
    if args.refresh_schema:
        check_target(SCHEMA)
        snapshot = json.dumps(describe_schema(), ensure_ascii=False, indent=2)
        SCHEMA.write_text(snapshot + "\n", encoding="utf-8")
    elif args.check_schema:
        if json.loads(read(SCHEMA)) != describe_schema():
            raise SystemExit("Схема или число строк изменились. Проверьте trainer/schema.json.")
        print("Схема тренажёра совпадает с academy.")
    if args.trial_inventory or args.skill_inventory:
        with contextlib.redirect_stdout(sys.stderr):
            catalog = bundle(inventory=args.trial_inventory, skill_inventory=args.skill_inventory)
        print(catalog)
    elif not args.check_schema:
        bundle(preview=args.offline_digest)
