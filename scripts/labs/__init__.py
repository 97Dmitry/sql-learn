"""Проверенные опыты курса. Точка входа — scripts/check-lecture-labs.py."""
import hashlib
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def reviewed_blocks():
    """Сначала сверить все источники. Для исполнения вернуть проверенный текст из памяти."""
    approved = {}
    sources = set()
    manifest = Path(__file__).with_name("blocks.sha256")
    for line in manifest.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        digest, name, source = line.split()
        require(re.fullmatch(r"[a-z][a-z0-9_]*", name), f"Недопустимое имя опыта: {name}")
        require(name not in approved, f"Дублируется имя опыта: {name}")
        require(source not in sources, f"Дублируется источник: {source}")
        sources.add(source)
        if source == "scripts/check-lab-data.sql":
            path = ROOT / source
            number = None
        else:
            require(source == "labs/README.md:3" or re.fullmatch(
                r"module-(?:0[89]|1[0-5])/lesson-\d\d-[a-z0-9-]+/lecture/\d\d-[a-z0-9-]+\.md:[1-9]\d*",
                source), f"Недопустимый источник: {source}")
            chapter, number = source.split(":")
            path = ROOT / "course" / chapter
        require(path.resolve() == path, f"Ссылка вместо источника опыта: {source}")
        sql = path.read_text(encoding="utf-8")
        if number is not None:
            blocks = re.findall(r"^```sql\n(.*?)\n```$", sql, re.M | re.S)
            require(int(number) <= len(blocks), f"Нет SQL-блока: {source}")
            sql = blocks[int(number) - 1]
        require(sql.strip() and not any(line.lstrip().startswith("\\") for line in sql.splitlines()),
                f"Пустой SQL или метакоманда psql: {source}")
        require(hashlib.sha256(sql.encode()).hexdigest() == digest, f"Проверьте SQL вручную: {source}")
        approved[name] = sql
    require(approved, "Пустой список проверенных опытов")
    return approved
