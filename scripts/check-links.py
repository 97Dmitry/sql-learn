#!/usr/bin/env python3
"""Проверка целостности перекрестных ссылок в материалах курса.

Ловит два класса разрушений, которые иначе обнаруживает только ученик:
  * ссылка на несуществующий файл (файл переименован или удален);
  * ссылка на несуществующий якорь (раздел переименован).

Второй случай — основная защита справочных карточек: карточка производна от
лекции, и переименование раздела лекции обязано ломать сборку, а не тихо
оставлять карточку указывающей в пустоту.

Запуск: scripts/check-links.py [корень]   (по умолчанию — корень репозитория)
Код возврата: 0 — целостно, 1 — есть разрывы.
"""
from __future__ import annotations

import os
import re
import sys
import unicodedata
from pathlib import Path

LINK_RE = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
HEADING_RE = re.compile(r"^(#{1,6})\s+(.*?)\s*$", re.M)
FENCE_RE = re.compile(r"^\s*```")
SKIP_DIRS = {".git", "node_modules", ".venv", "__pycache__", "course-state",
             "submissions", "reviews", "codex-home", "bin", "dist"}
IMAGE_RE = re.compile(r'<(?:img|source)\b[^>]*?\bsrc(?:set)?="([^"]+)"', re.I)


def private(path: Path) -> bool:
    return bool(SKIP_DIRS.intersection(path.parts)) or path.as_posix() == "course/progress.md"


def strip_code_fences(text: str) -> str:
    """Убирает содержимое ``` блоков: примеры внутри них ссылками не являются."""
    out, inside = [], False
    for line in text.splitlines():
        if FENCE_RE.match(line):
            inside = not inside
            continue
        out.append("" if inside else line)
    return "\n".join(out)


def slugify(heading: str) -> str:
    """Якорь в стиле GitHub: markdown-разметка снята, регистр опущен, пробелы -> дефисы."""
    text = heading
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"\*\*([^*]*)\*\*", r"\1", text)
    text = re.sub(r"\*([^*]*)\*", r"\1", text)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = unicodedata.normalize("NFC", text).lower().strip()
    text = "".join(ch for ch in text if ch.isalnum() or ch in " -_")
    # В GFM два пробела вокруг удаленного знака дают два дефиса.
    return text.replace(" ", "-")


def anchors_of(path: Path) -> set[str]:
    body = strip_code_fences(path.read_text(encoding="utf-8"))
    found: set[str] = set()
    for _, heading in HEADING_RE.findall(body):
        slug = slugify(heading)
        if not slug:
            continue
        # GitHub разводит дубликаты суффиксами -1, -2, ...
        candidate, n = slug, 1
        while candidate in found:
            candidate, n = f"{slug}-{n}", n + 1
        found.add(candidate)
    return found


def main() -> int:
    root = Path(sys.argv[1] if len(sys.argv) > 1 else __file__).resolve()
    if root.is_file():
        root = root.parent.parent
    files = []
    for parent, dirs, names in os.walk(root):
        dirs[:] = [name for name in dirs if name not in SKIP_DIRS]
        for name in names:
            path = Path(parent) / name
            if name.endswith(".md") and not private(path.relative_to(root)) and not path.is_symlink():
                files.append(path)
    anchor_cache: dict[Path, set[str]] = {}
    broken: list[str] = []

    for path in files:
        body = strip_code_fences(path.read_text(encoding="utf-8"))
        images = [part.strip().split()[0] for src in IMAGE_RE.findall(body)
                  for part in src.split(",") if part.strip()]
        for target in LINK_RE.findall(body) + images:
            if target.startswith(("http://", "https://", "mailto:")):
                continue
            file_part, _, anchor = target.partition("#")
            dest = path.parent if not file_part else (path.parent / file_part)
            dest = dest.resolve() if file_part else path
            rel = path.relative_to(root)
            if not dest.is_relative_to(root) or file_part.startswith("/"):
                broken.append(f"{rel}: локальная ссылка выходит за пределы проекта -> {target}")
                continue
            if private(dest.relative_to(root)):
                broken.append(f"{rel}: ссылка на локальный материал -> {target}")
                continue
            if file_part and not dest.exists():
                broken.append(f"{rel}: нет файла -> {target}")
                continue
            if anchor and dest.suffix == ".md":
                if dest not in anchor_cache:
                    anchor_cache[dest] = anchors_of(dest)
                if anchor not in anchor_cache[dest]:
                    broken.append(f"{rel}: нет якоря -> {target}")

    if broken:
        print(f"РАЗРЫВЫ ССЫЛОК: {len(broken)}")
        for item in broken:
            print(f"  {item}")
        return 1
    print(f"ссылки целы: проверено {len(files)} md-файлов")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
