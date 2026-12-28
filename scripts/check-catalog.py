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
TOPICS = ("Prerequisites", "Covered Now", "Adjacent Concepts", "Explicitly Deferred",
          "Persistent Risk Areas", "Ready For Next")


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
        r"|(?:^|/)(?:\.env|profile\.json|profile\.lock|\.profile-.*\.tmp|"
        r"SQL-Learn-.*\.json|sql-learn\.csv|docker-lab\.json|github-support-request\.txt)$"
        r"|^(?:course/progress\.md|scripts/student-events\.sql)$"
        r"|^trainer/(?:bin|(?:cmd/sql-learn/)?web/dist|public/bundle)/"
        r"|^trainer/.*\.(?:syso|exe)$", re.I)
    if any(forbidden.search(path.decode("utf-8", "surrogateescape")) for path in paths.split(b"\0")):
        raise ValueError("В индексе Git есть личные данные или производные файлы. Проверь git ls-files.")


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
            headings = re.findall(r"^## (.*)$", text(lesson / "topics.md"), re.M)
            for heading in TOPICS:
                if heading not in headings:
                    raise ValueError(f"{key}: нет «{heading}» в topics.md")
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
                sql = lesson / "submissions" / (md.stem + ".sql")
                body = text(md)
                if re.search(r"^\s*-\s+\[[xX]\]|^> \*\*Статус.*закрыта|(?:submissions|reviews)/", body, re.M):
                    raise ValueError(f"{key}: удали личные отметки и ссылки на работы из {md.name}")
                parsed = GEN["parse"](body)
                practices += 1
                tasks += parsed["count"]
                expected = GEN["render"](parsed, md, sql, ROOT)
                if len(re.findall(r"^-- task \d+$", expected, re.M)) != parsed["count"]:
                    raise ValueError(f"{key}: при подготовке {sql.name} потеряны условия")
    print(f"Модули: {len(modules)}, уроки: {lessons}, темы: {topics}, практики: {practices}, задания: {tasks}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pristine", action="store_true", help="проверить индекс Git на личные файлы")
    try:
        check(parser.parse_args().pristine)
    except (OSError, ValueError, subprocess.CalledProcessError, GEN["ParseError"]) as exc:
        sys.exit(str(exc))
