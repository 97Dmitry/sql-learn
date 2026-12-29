#!/usr/bin/env python3
"""Проверка издания по условиям практик. Личные работы не открываются."""
from __future__ import annotations

import argparse
from pathlib import Path
import re
import runpy
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
COURSE = ROOT / "course"
GEN = runpy.run_path(str(ROOT / "scripts/gen-submission.py"))
BUILD = runpy.run_path(str(ROOT / "scripts/build-trainer-course.py"))
TOPICS = ("Предварительные знания", "Темы урока", "Смежные темы", "За рамками урока",
          "Типичные ошибки", "Что нужно уметь после урока")


def text(path: Path) -> str:
    if not path.is_file() or path.is_symlink() or not path.stat().st_size:
        raise ValueError(f"нет непустого файла: {path.relative_to(ROOT)}")
    return path.read_text(encoding="utf-8")


def links(path: Path) -> set[Path]:
    return {(path.parent / name).resolve()
            for name in re.findall(r"\]\(([^#\s)]+)(?:#[^)]*)?\)", text(path))
            if ":" not in name}


def sequence(paths: list[Path], pattern: str) -> None:
    for n, path in enumerate(paths, 1):
        if not re.fullmatch(pattern % n, path.name) or path.is_symlink():
            raise ValueError(f"пропуск или неверное имя у {path.relative_to(ROOT)}, ожидается №{n:02d}")


def check_publication() -> None:
    # Проверяем индекс, включая принудительно добавленные файлы. В архиве нет Git.
    if not (ROOT / ".git").exists():
        return
    paths = subprocess.check_output(["git", "ls-files", "--cached", "-z"], cwd=ROOT)
    forbidden = re.compile(
        r"(?:^|/)(?:submissions|reviews|course-state|codex-home|node_modules)(?:/|$)"
        r"|(?:^|/)(?:\.env|profile(?:-v[0-9]+)?\.json|profile\.lock|\.profile-.*\.tmp|"
        r"SQL-Learn-.*\.json|sql-learn\.csv|docker-lab\.json|github-support-request\.txt)$"
        r"|^(?:course/progress\.md|scripts/student-events\.sql)$"
        r"|^trainer/(?:bin|(?:cmd/sql-learn/)?web/dist|public/bundle)/"
        r"|^trainer/.*\.(?:syso|exe)$", re.I)
    if any(forbidden.search(path.decode("utf-8", "surrogateescape")) for path in paths.split(b"\0")):
        raise ValueError("В индексе Git есть личные данные или производные файлы. Проверь git ls-files.")


def check_practice(md: Path, body: str, lesson_id: str) -> int:
    """Сверяем содержимое двух представлений с исходником независимо от parse()."""
    parsed = GEN["parse"](body)
    sql = GEN["render"](parsed, md, ROOT)
    app = BUILD["practice"](md, lesson_id)
    key = md.relative_to(COURSE)
    prefix = f"{lesson_id}.{md.stem[-2:]}"
    general, blocks, tasks = [], {}, []
    code = re.compile(r"`[^`\n]*`")
    # Границы разделов и чекбоксов берём из исходного Markdown. Не используем
    # parsed для ожидаемых текстов: иначе оба потребителя теряют одно и то же.
    for part in re.split(r"(?m)(?=^## )", body.split("\n", 1)[1]):
        if not part.startswith("## Блок "):
            general.append(part)
            continue
        title, content = part[3:].split("\n", 1)
        parts = re.split(r"(?m)^- \[ \] (\d+)\. ", content)
        if parts[0].strip():
            blocks[title] = parts[0].strip()
        for n, text in zip(parts[1::2], parts[2::2]):
            paragraphs = re.split(r"\n(?:[ \t]*\n)+", text.strip())
            statement = "\n\n".join(" ".join(line.strip() for line in p.splitlines()) for p in paragraphs)
            if re.search(r"(?<!\n\n)\bВопросы?:", code.sub("_", statement)):
                raise ValueError(f"{key}, задание {n}: начни вопрос с отдельного абзаца")
            tasks.append({"id": f"{prefix}.{int(n):02}", "number": int(n),
                          "block": title, "text": statement})
    intro = "".join(general).strip()
    headings = re.findall(r"(?m)^## (.+)$", intro)
    for section in ("Контекст", "Правила сдачи", "Требования к результату", "Оценка"):
        if headings.count(section) != 1:
            raise ValueError(f"{key}: нужен один раздел «{section}»")
    # Именно этот фрагмент тренажёр показывает в «Контексте практики».
    if not intro.startswith("## Контекст\n") or headings[:2] != ["Контекст", "Правила сдачи"]:
        raise ValueError(f"{key}: начни с разделов «Контекст» и «Правила сдачи»")
    for part in general:
        if part.startswith("## ") and not part.partition("\n")[2].strip():
            raise ValueError(f"{key}: пустой раздел «{part[3:].strip()}»")
    if app["intro"] != intro or app["blockIntros"] != blocks:
        raise ValueError(f"{key}: в тренажёре изменились общие условия или указания блока")
    if app["id"] != prefix or app["tasks"] != tasks:
        raise ValueError(f"{key}: в тренажёре изменился номер, блок или текст задания")

    # В шаблоне допускается перенос строк. Проверяем и место каждой инструкции.
    expected = [intro]
    last = None
    for task in tasks:
        if task["block"] != last:
            last = task["block"]
            expected.extend([last, blocks.get(last, "")])
        expected.extend([f"task {task['number']:02}", task["text"]])
    actual = [line[3:] for line in sql.splitlines() if line.startswith(("--   ", "-- Блок ", "-- task "))]
    if " ".join(actual).split() != " ".join(expected).split():
        raise ValueError(f"{key}: условия и задания шаблона .sql расходятся с Markdown")
    if code.findall("\n".join(actual)) != code.findall("\n".join(expected)):
        raise ValueError(f"{key}: изменился или разорван фрагмент кода в шаблоне .sql")
    return len(tasks)


def check(pristine: bool) -> None:
    if pristine:
        check_publication()
    modules = sorted(COURSE.glob("module-*"))
    sequence(modules, r"module-%02d")
    overview = links(COURSE / "00-overview.md")
    if len(modules) != 15 or {m / "README.md" for m in modules} - overview:
        raise ValueError("карта курса должна содержать ссылки на все 15 модулей")

    index = links(COURSE / "reference-index.md")
    cards = {p: links(p) for p in (COURSE / "reference").glob("*.md") if p.name != "README.md"}
    if set(cards) - links(COURSE / "reference/README.md"):
        raise ValueError("карточка отсутствует в оглавлении справочника")
    lessons = tasks = practices = topics = 0
    for module in modules:
        contents = links(module / "README.md")
        dirs = sorted(module.glob("lesson-*"))
        if not dirs:
            raise ValueError(f"{module.name}: нет уроков")
        sequence(dirs, r"lesson-%02d-[a-z0-9-]+")
        for lesson in dirs:
            lessons += 1
            key = lesson.relative_to(COURSE)
            toc = lesson / "lecture/README.md"
            if toc not in contents:
                raise ValueError(f"{key}: нет ссылки на лекцию в модуле")
            outline = links(toc)
            text(lesson / "summary.md")
            sections = re.split(r"(?m)^## (.*)$", text(lesson / "topics.md"))
            headings = sections[1::2]
            for heading in TOPICS:
                if headings.count(heading) != 1 or not sections[2::2][headings.index(heading)].strip():
                    raise ValueError(f"{key}: в topics.md нужен один непустой раздел «{heading}»")
            files = sorted(toc.parent.glob("[0-9][0-9]-*.md"))
            chapters = [p for p in files if 0 < int(p.name[:2]) < 90]
            if not chapters or set(files) - outline:
                raise ValueError(f"{key}: нет тем или пропуск в оглавлении: {set(files) - outline}")
            sequence(chapters, r"%02d-[a-z0-9-]+\.md")
            for chapter in chapters:
                topics += 1
                if chapter not in index:
                    raise ValueError(f"{key}: нет {chapter.name} в указателе")
                if not any(chapter in cards[card] for card in links(chapter) & cards.keys()):
                    raise ValueError(f"{key}: нет взаимной ссылки с карточкой у {chapter.name}")

            attempts = sorted((lesson / "practices").glob("practice-*.md"))
            if not attempts:
                raise ValueError(f"{key}: нет практики")
            sequence(attempts, r"practice-%02d\.md")
            for md in attempts:
                if md not in contents:
                    raise ValueError(f"{key}: нет ссылки на {md.name} в модуле")
                body = text(md)
                if re.search(r"^\s*-\s+\[[xX]\]|^> \*\*Статус.*закрыта|(?:submissions|reviews)/", body, re.M):
                    raise ValueError(f"{key}: удали личные отметки и ссылки на работы из {md.name}")
                practices += 1
                tasks += check_practice(md, body, f"{module.name[-2:]}.{lesson.name[7:9]}")
    print(f"Модули: {len(modules)}, уроки: {lessons}, темы: {topics}, практики: {practices}, задания: {tasks}.")
    BUILD["bundle"](check_only=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pristine", action="store_true", help="проверить индекс Git на личные файлы")
    try:
        check(parser.parse_args().pristine)
    except (OSError, ValueError, subprocess.CalledProcessError, GEN["ParseError"]) as exc:
        sys.exit(str(exc))
