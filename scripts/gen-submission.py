#!/usr/bin/env python3
"""Сгенерировать рабочий шаблон сдачи из markdown-практики.

Источник истины — practices/practice-XX.md. Файл submissions/practice-XX.sql
является производным артефактом: текст заданий переносится в него комментариями,
чтобы условие и место для ответа лежали в одном окне.

Использование:
    scripts/gen-submission.py course/module-02/lesson-01-type-resolution/practices/practice-01.md
    scripts/gen-submission.py <путь> --force     # перезаписать файл с ответами
    scripts/gen-submission.py <путь> --stdout    # напечатать, ничего не трогая
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

WIDTH = 100
PREFIX = "--   "

RE_H1 = re.compile(r"^#\s+(.*\S)\s*$")
RE_H2 = re.compile(r"^##\s+(.*\S)\s*$")
RE_BLOCK = re.compile(r"^##\s+(Блок\s+.*\S)\s*$")
RE_TASK = re.compile(r"^-\s+\[[ xX]\]\s+(\d+)\.\s+(.*\S)\s*$")


class ParseError(RuntimeError):
    pass


def comment(text: str) -> list[str]:
    """Переносить между словами, сохраняя SQL и пробелы внутри `…`."""
    lines = []
    start = 0
    # В практиках используется однострочный код в одиночных обратных кавычках.
    # Токен длиннее WIDTH безопаснее оставить целым, чем разбить литерал.
    for word in re.finditer(r"(?:`[^`]*`|[^\s`]+|`)+", text):
        if word.end() - start > WIDTH - len(PREFIX) and text[start:word.start()].strip():
            lines.append(PREFIX + text[start:word.start()].rstrip())
            start = word.start()
    return lines + [PREFIX + text[start:]]


def parse(md: str) -> dict:
    title = None
    intro: list[str] = []
    instructions: dict[str, list[str]] = {}
    items: list[tuple[str, str | tuple[str, str]]] = []
    block = None
    seen_numbers: list[int] = []

    # Индекс последнего добавленного задания: пока он не None, отступенные строки
    # считаются продолжением его текста. Без этого многострочная постановка молча
    # обрезалась до первой строки — а .sql и есть то, что ученик читает во время
    # работы, то есть он получал неполное условие без единого предупреждения.
    open_task: int | None = None

    for raw in md.splitlines():
        line = raw.rstrip()

        if re.match(r"^\s+-\s+\[[ xX]\]", line):
            raise ParseError("чекбокс задания должен начинаться с первой позиции строки")

        if open_task is not None:
            if not line.strip():
                open_task = None
            elif line[:1].isspace():
                number, text = items[open_task][1]
                items[open_task] = ("task", (number, f"{text} {line.strip()}"))
                continue

        m = RE_H1.match(line)
        if m:
            if title is not None or intro or items:
                raise ParseError("у практики должен быть один заголовок первого уровня в начале файла")
            title = m.group(1)
            continue

        m = RE_TASK.match(line)
        if m:
            if not block:
                raise ParseError(f"задание {m.group(1)} вне раздела «## Блок …»")
            number = int(m.group(1))
            seen_numbers.append(number)
            items.append(("task", (m.group(1), m.group(2))))
            open_task = len(items) - 1
            continue

        if re.match(r"^\s*-\s+\[[ xX]\]", line):
            raise ParseError(f"не удалось прочитать условие задания: {line[:80]}")

        open_task = None

        if RE_H2.match(line):
            if block and items[-1][0] == "block":
                raise ParseError(f"{block}: нет заданий")
            m = RE_BLOCK.match(line)
            block = m.group(1) if m else None
            if block:
                if block in instructions:
                    raise ParseError(f"повтор заголовка: {block}")
                instructions[block] = []
                items.append(("block", block))
            else:
                intro.append(line)
            continue

        if not block:
            if title or line:
                intro.append(line)
        elif items[-1][0] == "block":
            instructions[block].append(line)
        elif line:
            # «Ленивое» продолжение Markdown нельзя отличить от отдельного правила.
            raise ParseError(f"{block}: помести указания перед первым заданием, продолжение задачи — с отступом: {line[:60]}")

    if title is None:
        raise ParseError("не найден заголовок первого уровня (# ...)")
    if not seen_numbers:
        raise ParseError("не найдено ни одного задания вида `- [ ] N. текст`")
    if items[-1][0] == "block":
        raise ParseError(f"{block}: нет заданий")

    expected = list(range(1, len(seen_numbers) + 1))
    if seen_numbers != expected:
        raise ParseError(
            f"нумерация заданий не сплошная: {seen_numbers} вместо 1..{len(seen_numbers)}"
        )

    # Заголовки и общие требования не зависят от перечня разделов в конкретном уроке.
    return {"title": title, "intro": "\n".join(intro).strip(),
            "blockIntros": {k: "\n".join(v).strip() for k, v in instructions.items() if any(v)},
            "items": items, "count": len(seen_numbers)}


def instructions(text: str) -> list[str]:
    return [part for line in text.splitlines() for part in (comment(line) if line else ["--"])]


def render(parsed: dict, md_path: Path, repo_root: Path) -> str:
    md_rel = md_path.resolve().relative_to(repo_root).as_posix()

    out: list[str] = []
    out.append(f"-- {parsed['title']}")
    out.append("--")
    out.append(f"-- Сгенерировано из {md_rel} скриптом scripts/gen-submission.py.")
    out.append("-- Условия заданий продублированы комментариями; источник истины — markdown.")
    out.append("--")

    out.extend(instructions(parsed["intro"]))
    out.append("--")

    if re.search(r"/module-(?:0[89]|1[0-5])/", md_rel):
        out.append("-- Лаборатория: выполняй только согласованные шаги по отдельности.")
        out.append("-- Явно указывай схему. Сценарии разных сессий и ожидаемые ошибки разделяй.")
    else:
        out.append("-- Выполняй запросы по одному под sql_student, ожидаемые ошибки проверяй отдельно.")
        out.append("")
        out.append("SET search_path TO academy, public;")

    for kind, payload in parsed["items"]:
        if kind == "block":
            out.append("")
            out.append("")
            out.append("-- " + "=" * (WIDTH - 3))
            out.append(f"-- {payload}")
            out.append("-- " + "=" * (WIDTH - 3))
            out.extend(instructions(parsed["blockIntros"].get(payload, "")))
        else:
            number, text = payload
            out.append("")
            out.append(f"-- task {int(number):02d}")
            out.extend(comment(text))
            out.append("")

    return "\n".join(out).rstrip() + "\n"


def contains_template(sql: str, template: str) -> bool:
    """Разрешены вставки ответов между неизмененными строками условий."""
    lines = iter(line.rstrip() for line in sql.splitlines())
    return all(line.rstrip() in lines for line in template.splitlines() if line.strip())


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("practice", type=Path, help="путь к practices/practice-XX.md")
    parser.add_argument("--force", action="store_true", help="перезаписать шаблон, даже если в нем есть ответы")
    parser.add_argument("--stdout", action="store_true", help="напечатать результат вместо записи")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    md_path = args.practice
    if not md_path.is_file():
        print(f"ошибка: файл не найден: {md_path}", file=sys.stderr)
        return 2
    if (md_path.parent.name != "practices"
            or not re.fullmatch(r"practice-\d{2}\.md", md_path.name)):
        print(f"ошибка: ожидался файл внутри practices/, получен {md_path}", file=sys.stderr)
        return 2
    if not md_path.resolve().is_relative_to(repo_root):
        print(
            f"ошибка: {md_path} лежит вне репозитория {repo_root}. "
            "Шаблон собирается по путям относительно корня курса.",
            file=sys.stderr,
        )
        return 2

    sql_path = md_path.resolve().parent.parent / "submissions" / (md_path.stem + ".sql")
    if md_path.is_symlink() or sql_path.is_symlink() or sql_path.parent.is_symlink():
        print("отказ: шаблон и практика должны лежать в обычных файлах и каталогах", file=sys.stderr)
        return 2

    try:
        parsed = parse(md_path.read_text(encoding="utf-8"))
    except ParseError as exc:
        print(f"ошибка разбора {md_path}: {exc}", file=sys.stderr)
        return 2

    rendered = render(parsed, md_path, repo_root)

    if args.stdout:
        sys.stdout.write(rendered)
        return 0

    exists = sql_path.exists()
    if exists:
        old = sql_path.read_text(encoding="utf-8")
        if old == rendered:
            print(f"без изменений: {sql_path.relative_to(repo_root)}")
            return 0
        # Прогноз, объяснение ошибки и проект администратора тоже ответы.
        # От старой редакции условия их надежно отличить невозможно.
        if old.strip() and not args.force:
            print(
                f"отказ: {sql_path.relative_to(repo_root)} отличается от нового шаблона.\n"
                "Сравни с --stdout и сохрани ответы, включая комментарии. "
                "--force допустим только для согласованного сброса или проверенного пустого шаблона.",
                file=sys.stderr,
            )
            return 1

    sql_path.parent.mkdir(parents=True, exist_ok=True)
    with sql_path.open("w" if exists else "x", encoding="utf-8") as file:
        file.write(rendered)
    print(f"записано: {sql_path.relative_to(repo_root)} ({parsed['count']} заданий)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
