"""Validate the trainer version locally or compare it to a CI event's base commit."""
import argparse
import json
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[1]


def components(version: str) -> tuple[int, ...]:
    # Windows VERSIONINFO stores four 16-bit words. The fourth is always zero.
    number = r"(?:0|[1-9][0-9]{0,4})"
    if not isinstance(version, str) or not re.fullmatch(rf"{number}\.{number}\.{number}", version):
        raise ValueError(f"Ожидается версия MAJOR.MINOR.PATCH без ведущих нулей: {version!r}")
    parts = tuple(map(int, version.split(".")))
    if max(parts) > 65535:
        raise ValueError("Часть версии не помещается в VERSIONINFO Windows")
    return parts


def package_version(root: Path) -> str:
    version = json.loads((root / "trainer/package.json").read_text())["version"]
    components(version)
    lock = json.loads((root / "trainer/package-lock.json").read_text())
    if lock["version"] != version or lock["packages"][""]["version"] != version:
        raise ValueError("Версии в package.json и package-lock.json расходятся")
    return version


def release_required(root: Path, before: str, version: str) -> bool:
    previous, current = components(before), components(version)
    if current < previous:
        raise ValueError(f"Понижение версии запрещено: {before} → {version}")
    if current == previous:
        return False
    notes = root / f"docs/releases/v{version}.md"
    if not notes.is_file() or not notes.read_text().strip():
        raise ValueError(f"Добавь описание выпуска: {notes.relative_to(root)}")
    return True


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", help="SHA базового коммита PR или main до push")
    args = parser.parse_args()
    version = package_version(ROOT)
    if args.base is None:
        print(version)
        return
    if not re.fullmatch("[a-f0-9]{40}", args.base) or args.base == "0" * 40:
        raise ValueError("Не удалось определить базовый коммит")
    before = json.loads(subprocess.check_output(
        ["git", "show", f"{args.base}:trainer/package.json"], cwd=ROOT,
    ))["version"]
    publish = release_required(ROOT, before, version)
    print(f"version={version}")
    print(f"release={'true' if publish else 'false'}")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, OSError, subprocess.CalledProcessError) as err:
        raise SystemExit(str(err)) from err
