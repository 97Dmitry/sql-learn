#!/usr/bin/env python3
"""Проверка структуры лекций: разделы-ориентиры и язык заголовков.

Зачем: лекция обязана работать не только как последовательное чтение, но и как
справочник. Справочник держится на том, что одноименные разделы называются
одинаково во всех уроках. Пока это правило жило только в тексте шаблона, два
урока модуля 01 разъехались: урок 01 писался по языковой политике AGENTS.md
(русские заголовки), урок 02 — по шаблону лекции (английские). Обнаружилось
это только сплошным аудитом.

Проверяется два инварианта:

  1. Обязательные ориентиры на месте. Часть — в конкретных файлах
     (`00-orientation.md`, `90-self-check.md`, `91-further-reading.md`),
     часть — где-нибудь в теле лекции.
  2. Заголовок без кириллицы обязан быть ориентиром. Тематические заголовки
     пишутся по-русски; английский тематический заголовок — дефект, а не стиль.
     Исключения: заголовки из одних SQL-ключевых слов (`## LIMIT, FETCH, OFFSET`,
     `### AND`) и именованное замечание `Advanced Note: <название>`.

Полный список ориентиров и обоснование — AGENTS.md, раздел «Технические мелочи».

Запуск: scripts/check-lecture-structure.py [корень]
Код возврата: 0 — структура цела, 1 — есть расхождения.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

LANDMARKS = {
    "Definitions",
    "Syntax and Forms",
    "Logical Model",
    "Core Examples",
    "Counterexamples and Anti-Patterns",
    "Advanced Notes",
    "Hidden Pitfalls",
    "Expected Questions",
    "Anti-Gap Audit",
    "Practice Transfer",
    "Long Read",
    "Sources",
    "Self-Study Prompts",
    "In Scope",
    "Adjacent Concepts",
    "Explicitly Deferred",
}

# Ориентиры, обязательные в конкретном файле урока.
REQUIRED_IN_FILE = {
    "00-orientation.md": ["Цель урока", "Ожидаемые результаты", "In Scope",
                          "Adjacent Concepts", "Explicitly Deferred"],
    "90-self-check.md": ["Expected Questions", "Anti-Gap Audit", "Practice Transfer"],
    "91-further-reading.md": ["Long Read", "Sources", "Self-Study Prompts"],
}

# Ориентиры, обязательные где-нибудь в теле лекции (файлы NN-<topic>.md).
REQUIRED_IN_LECTURE = [
    "Definitions",
    "Syntax and Forms",
    "Logical Model",
    "Core Examples",
    "Counterexamples and Anti-Patterns",
    "Advanced Notes",
    "Hidden Pitfalls",
]

HEADING_RE = re.compile(r"^(#{2,6})\s+(.*?)\s*$", re.M)
FENCE_RE = re.compile(r"^\s*```")
CYRILLIC_RE = re.compile(r"[а-яА-ЯёЁ]")


def headings(path: Path, problems: list[str]) -> list[str]:
    """У родительского раздела может быть содержимое только в подразделах."""
    out, pending, inside = [], [], False
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if FENCE_RE.match(line):
            inside = not inside
            continue
        m = None if inside else HEADING_RE.match(line)
        if m:
            level = len(m.group(1))
            while pending and pending[-1][0] >= level:
                _, start, name = pending.pop()
                problems.append(f"{path}:{start}: пустой раздел «{name}»")
            pending.append((level, n, m.group(2)))
            out.append(m.group(2))
        elif line.strip() and not line.startswith(("<!--", "---", "[Оглавление]", "[К оглавлению]")):
            pending.clear()
    for _, start, name in pending:
        problems.append(f"{path}:{start}: пустой раздел «{name}»")
    if inside:
        problems.append(f"{path}: не закрыт блок кода")
    return out


def is_sql_shaped(heading: str) -> bool:
    """Заголовок из одних SQL-ключевых слов: `## LIMIT, FETCH, OFFSET`, `### AND`."""
    bare = re.sub(r"`[^`]*`", " ", heading)          # снять код в бэктиках
    bare = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", bare)  # раскрыть ссылки
    words = re.findall(r"[A-Za-z][A-Za-z_-]*", bare)
    return bool(words) and all(w.isupper() for w in words)


def check(root: Path) -> int:
    problems: list[str] = []
    lectures = [path / "lecture" for path in sorted(root.glob("course/module-*/lesson-*")) if path.is_dir()]
    if not lectures:
        print("не найдено ни одной папки lecture/ — проверять нечего")
        return 1

    for lecture in lectures:
        rel = lecture.relative_to(root)
        seen_in_lecture: set[str] = set()
        for filename in ["README.md", *REQUIRED_IN_FILE]:
            if not (lecture / filename).is_file():
                problems.append(f"{rel}/{filename}: нет обязательного файла")

        for path in sorted(lecture.glob("*.md")):
            if path.name == "README.md":
                continue
            found = headings(path, problems)

            for h in found:
                if CYRILLIC_RE.search(h) or h in LANDMARKS:
                    continue
                if is_sql_shaped(h) or h.startswith("Advanced Note:"):
                    continue
                problems.append(
                    f"{rel}/{path.name}: заголовок «{h}» не ориентир и не по-русски"
                )

            if path.name in REQUIRED_IN_FILE:
                for landmark in REQUIRED_IN_FILE[path.name]:
                    if landmark not in found:
                        problems.append(f"{rel}/{path.name}: нет обязательного раздела «{landmark}»")
            elif re.match(r"^\d{2}-", path.name):
                seen_in_lecture.update(h for h in found if h in LANDMARKS)

        for landmark in REQUIRED_IN_LECTURE:
            if landmark not in seen_in_lecture:
                problems.append(f"{rel}: во всей лекции нет раздела «{landmark}»")

    if problems:
        print(f"СТРУКТУРА ЛЕКЦИЙ НАРУШЕНА: {len(problems)}")
        for item in problems:
            print(f"  {item}")
        return 1
    print(f"структура лекций цела: проверено {len(lectures)} уроков")
    return 0


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else __file__).resolve()
    if root.is_file():
        root = root.parent.parent
    return check(root)


if __name__ == "__main__":
    raise SystemExit(main())
