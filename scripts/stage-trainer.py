#!/usr/bin/env python3
"""Собрать только публичные ресурсы и лицензии для go:embed."""

import json
from pathlib import Path
import re
import shutil
import subprocess

TRAINER = Path(__file__).resolve().parents[1] / "trainer"
PUBLIC = TRAINER / "public"
WEB = TRAINER / "cmd/sql-learn/web"
DIST = WEB / "dist"
FILES = {"logo.svg", "bundle/course.json", "bundle/init.sql", "bundle/case-1.sql", "bundle/case-2.sql", "bundle/sql-learn-lab.zip"}
ASSET = re.compile(r"assets/[\w.-]+-[\w-]{8}\.(js|css|woff2|wasm|data)", re.ASCII)


def notices():
    # Include the worker, lazy imports, fonts and their transitive dependencies,
    # even when the JS bundler cannot associate a WASM file with an npm package.
    go = Path(subprocess.check_output(["go", "env", "GOROOT"], text=True).strip())
    license_path = go / "LICENSE"
    if not license_path.is_file():  # В Arch Linux лицензия лежит вне GOROOT.
        license_path = Path("/usr/share/licenses/go/LICENSE")
    yield "Go runtime and standard library\n" + license_path.read_text(encoding="utf-8")
    pgx = json.loads(subprocess.check_output([
        "go", "list", "-json", "github.com/jackc/pgx/v5/pgproto3",
    ], cwd=TRAINER, text=True))["Module"]
    yield f"{pgx['Path']} {pgx['Version']} (pgproto3)\n" + (Path(pgx["Dir"]) / "LICENSE").read_text(encoding="utf-8")
    yield (TRAINER / "postgres-license.txt").read_text(encoding="utf-8")
    yield (TRAINER / "libpg-query-license.txt").read_text(encoding="utf-8")
    packages = json.loads((TRAINER / "package-lock.json").read_text(encoding="utf-8"))["packages"]
    for path, meta in sorted(packages.items()):
        if not path or meta.get("dev"):
            continue
        folder = TRAINER / path
        if not folder.resolve().is_relative_to(TRAINER / "node_modules"):
            raise ValueError(f"недопустимый путь зависимости: {path}")
        name = path.rsplit("node_modules/", 1)[-1]
        header = f"{name} {meta['version']} ({meta.get('license', '')})\n"
        licenses = sorted(p for p in folder.iterdir() if p.name.lower().startswith(("license", "licence", "notice")))
        if not licenses and meta.get("license") == "CC0-1.0":
            yield header + "https://creativecommons.org/publicdomain/zero/1.0/"
            continue
        if not licenses or any(p.is_symlink() or not p.is_file() for p in licenses):
            raise ValueError(f"проверь лицензию: {path}")
        yield header + "\n".join(p.read_text(encoding="utf-8") for p in licenses)


def verify():
    if WEB.resolve() != WEB or {p.name for p in WEB.iterdir()} != {"dist", "README.txt"}:
        raise ValueError(f"проверь путь и содержимое {WEB}: публикация остановлена")
    allowed = FILES | {"index.html", "third-party.txt"}
    for path in WEB.rglob("*"):
        if path.is_symlink() or (path.is_file() and path.stat().st_nlink != 1):
            raise ValueError(f"в сборке недопустимы ссылки: {path}")
        if path == WEB / "README.txt" or path in (DIST, DIST / "bundle", DIST / "assets"):
            continue
        name = path.relative_to(DIST).as_posix()
        if not path.is_file() or not (name in allowed or ASSET.fullmatch(name)):
            raise ValueError(f"неожиданный ресурс: {name}")


def main():
    verify()
    parser = list((DIST / "assets").glob("libpg-query-*.wasm"))
    wasm = TRAINER / "node_modules/libpg-query/wasm/libpg-query.wasm"
    if len(parser) != 1 or parser[0].read_bytes() != wasm.read_bytes():
        raise ValueError("в сборке нет установленной версии libpg-query.wasm")
    for name in sorted(FILES):
        src = PUBLIC / name
        if not src.is_file() or src.resolve() != src or src.stat().st_nlink != 1:
            raise ValueError(f"небезопасный ресурс: {src}")
        dest = DIST / name
        dest.parent.mkdir(exist_ok=True)
        shutil.copyfile(src, dest)
    (DIST / "third-party.txt").write_text("\n\n".join(notices()), encoding="utf-8")
    verify()
    print("Проверены ресурсы тренажёра. Лицензии: /third-party.txt.")


if __name__ == "__main__":
    main()
