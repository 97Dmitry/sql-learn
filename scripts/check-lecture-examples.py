#!/usr/bin/env python3
"""Сверка явно размеченных примеров PostgreSQL 18 с выводом в лекциях.

Список разрешенных запросов проходит ревью вместе со скриптами. Изменения
Markdown сами по себе не разрешают запуск нового SQL. Сдачи и лабораторные
сценарии не читаются. Формат списка: SHA-256, два пробела, путь:номер.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = Path(__file__).with_name("lecture-examples.sha256")
MARKER = "<!-- check:read -->"
EXAMPLE = re.compile(
    re.escape(MARKER) + r"\n```sql\n(.*?)\n```\n\n```text\n(.*?)\n```", re.S
)
BROWSER_MARKER = "<!-- check:browser -->"
BROWSER = re.compile(re.escape(BROWSER_MARKER) + r"\n```text\n(.*?)\n```", re.S)
BOUNDARY = "==END-OF-COURSE-SAMPLE=="


def fingerprint(sql: str) -> str:
    return hashlib.sha256(sql.encode("utf-8")).hexdigest()


def validate(query: str) -> None:
    if not re.match(r"^(SELECT|WITH|VALUES)\b", query, re.I) or ";" in query.rstrip(";"):
        raise ValueError(f"ожидался одиночный SELECT, WITH или VALUES: {query[:80]}")


def run_batch(queries: list[str]) -> list[str]:
    """По одному -c на запрос: psql не интерпретирует метакоманды внутри SQL."""
    args = [
        "docker", "exec", "-e",
        "PGOPTIONS=-c default_transaction_read_only=on -c statement_timeout=10s "
        "-c lock_timeout=2s -c search_path=pg_catalog,academy -c TimeZone=UTC "
        "-c DateStyle=ISO,MDY -c IntervalStyle=postgres -c extra_float_digits=1",
        os.environ.get("COURSE_CONTAINER", "sql-learn-postgres"),
        "psql", "-XqAt", "-v", "ON_ERROR_STOP=1", "-U", "sql_student", "-d", "sql_learn",
        "-P", "null=∅", "-F", " │ ",
    ]
    for query in queries:
        validate(query)
        args.extend(["-c", query, "-c", f"SELECT '{BOUNDARY}'"])
    result = subprocess.run(args, capture_output=True, encoding="utf-8", timeout=90)
    if result.returncode:
        n = result.stdout.count(BOUNDARY)
        raise ValueError(f"{result.stderr.strip()}\nЗапрос: {queries[n:n+1]}")
    parts = result.stdout.split(BOUNDARY + "\n")
    if len(parts) != len(queries) + 1 or parts[-1]:
        raise ValueError("не удалось разделить результаты запросов")
    return [s.removesuffix("\n") if s else "(0 строк)" for s in parts[:-1]]


def main() -> int:
    jobs = []
    actual = []
    browser = {}
    for path in sorted(ROOT.glob("course/module-*/lesson-*/lecture/*.md")):
        md = path.read_text(encoding="utf-8")
        examples = list(EXAMPLE.finditer(md))
        if len(examples) != md.count(MARKER):
            raise ValueError(f"{path.relative_to(ROOT)}: повреждена разметка контрольного примера")
        overrides = 0
        for i, example in enumerate(examples, 1):
            sql, expected = example.groups()
            key = f"{path.relative_to(ROOT).as_posix()}:{i}"
            actual.append(f"{fingerprint(sql)}  {key}")
            jobs.append((key, sql, expected))
            end = examples[i].start() if i < len(examples) else len(md)
            alternative = BROWSER.search(md, example.end(), end)
            if alternative:
                browser[key] = alternative[1]
                overrides += 1
        if overrides != md.count(BROWSER_MARKER):
            raise ValueError(f"{path.relative_to(ROOT)}: повреждена разметка браузерного вывода")
    approved = MANIFEST.read_text(encoding="utf-8").splitlines()
    if not jobs or actual != approved:
        print("Изменился список примеров. Проверь SQL перед обновлением разрешений.", file=sys.stderr)
        for line in sorted(set(actual) ^ set(approved)):
            print(("+" if line in actual else "-") + line, file=sys.stderr)
        return 1
    for _, query, _ in jobs:
        validate(query)
    if sys.argv[1:] == ["--json"]:
        print(json.dumps([(key, sql, text, browser.get(key)) for key, sql, text in jobs], ensure_ascii=False))
        return 0
    if sys.argv[1:] == ["--static"]:
        print(f"Список разрешенных выборок совпадает с лекциями: {len(jobs)}. SQL не запускался.")
        return 0
    if sys.argv[1:]:
        sys.exit("Использование: check-lecture-examples.py [--static|--json]")
    errors = 0
    for offset in range(0, len(jobs), 40):
        batch = jobs[offset:offset + 40]
        results = run_batch([sql for _, sql, _ in batch])
        for (key, _, expected), got in zip(batch, results):
            if got != expected:
                print(f"{key}: ожидалось\n{expected}\nполучено\n{got}", file=sys.stderr)
                errors += 1
    print(f"Контрольные примеры: {len(jobs)}, расхождений: {errors}")
    return int(bool(errors))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, subprocess.TimeoutExpired) as exc:
        sys.exit(str(exc))
