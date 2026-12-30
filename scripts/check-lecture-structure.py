#!/usr/bin/env python3
"""Состав лекций, заголовки, вопросы и источники. Запуск: check-lecture-structure.py [корень]"""
from __future__ import annotations

import re
import sys
from pathlib import Path

REQUIRED = ("README.md", "00-orientation.md", "90-self-check.md", "91-further-reading.md")
HEADING = re.compile(r"^(#{1,6})(?:[ \t]+(.*))?$")
LINK = re.compile(r"(?<![!\\])\[[^]\n]+\]\(([^)\s]+)\)")
PG18 = re.compile(r"https://www\.postgresql\.org/docs/18/[a-z0-9-]+\.html(?:#[^\s)]+)?")


def check_document(path: Path, problems: list[str]) -> bool:
    """Возвращает True, если в тексте есть непустой блок с примером."""
    source = path.read_text(encoding="utf-8")
    # Номера строк в сообщениях сохраняются и после удаления служебных пометок.
    source = re.sub(r"<!--.*?-->", lambda m: "\n" * m[0].count("\n"), source, flags=re.S)
    titles = sources = 0
    inside = example = in_sources = False
    pending = []
    prose, references = [], []
    for n, line in enumerate(source.splitlines(), 1):
        if line.lstrip().startswith("```"):
            inside = not inside
            continue
        if not line.strip():
            continue
        if inside:
            example = True
            pending.clear()
            continue
        if m := HEADING.match(line):
            level = len(m[1])
            name = (m[2] or "").strip()
            if level == 1:
                titles += 1
                if n != 1:
                    problems.append(f"{path}:{n}: заголовок лекции должен быть на первой строке")
            if level <= 2:
                in_sources = level == 2 and name == "Источники"
                sources += int(in_sources)
            # Язык определяет видимый текст ссылки. SQL в заголовке допустим.
            label = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", name)
            if not re.search(r"[А-Яа-яЁё]", label) and not (
                re.search(r"[A-Z]", label) and not re.search(r"[a-z]", label)
            ):
                problems.append(f"{path}:{n}: нужен заголовок на русском языке: «{name}»")
            # Раздел может целиком состоять из подразделов.
            while pending and pending[-1][0] >= level:
                _, start, title = pending.pop()
                problems.append(f"{path}:{start}: пустой раздел «{title}»")
            pending.append((level, n, name))
            continue
        if line.strip() == "---":
            continue
        # Ссылки и знаки вопроса в примерах разметки не видны как ссылки и вопросы.
        # Сохраняем непустую подпись у ссылок вида [`SELECT`](...).
        line = re.sub(r"(`+).*?\1", "_", line)
        prose.append(line)
        if in_sources:
            references.append(line)
        if not line.startswith(("[Оглавление]", "[К оглавлению]", "[К модулю]")):
            pending.clear()
    for _, start, title in pending:
        problems.append(f"{path}:{start}: пустой раздел «{title}»")
    if titles != 1:
        problems.append(f"{path}: нужен один заголовок первого уровня")
    if inside:
        problems.append(f"{path}: не закрыт блок кода")
    text = "\n".join(prose)
    if path.name == "00-orientation.md" and "../topics.md" not in LINK.findall(text):
        problems.append(f"{path}: нет ссылки на карту тем урока")
    if path.name == "90-self-check.md" and "?" not in re.sub(r"\]\([^)]*\)", "", text):
        problems.append(f"{path}: нет вопросов для самопроверки")
    if path.name == "91-further-reading.md":
        if sources != 1 or not any(PG18.fullmatch(url) for url in LINK.findall("\n".join(references))):
            problems.append(f"{path}: нужен один раздел «Источники» со ссылкой на документацию PostgreSQL 18")
    return example


def check_lecture(lecture: Path) -> list[str]:
    problems = []
    for filename in REQUIRED:
        if not (lecture / filename).is_file():
            problems.append(f"{lecture / filename}: нет обязательного файла")
    example = False
    for path in sorted(lecture.glob("*.md")):
        has_code = check_document(path, problems)
        if re.fullmatch(r"\d{2}-.+\.md", path.name) and 0 < int(path.name[:2]) < 90:
            example |= has_code
    if not example:
        problems.append(f"{lecture}: в основных главах нет примеров")
    return problems


def main() -> int:
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
    lectures = [p / "lecture" for p in sorted(root.glob("course/module-*/lesson-*")) if p.is_dir()]
    if not lectures:
        print("Не найдено ни одного урока.")
        return 1
    problems = [issue for lecture in lectures for issue in check_lecture(lecture)]
    if problems:
        print(f"Ошибок в структуре лекций: {len(problems)}")
        for item in problems:
            print(f"  {item}")
        return 1
    print(f"Проверена структура лекций. Уроков: {len(lectures)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
