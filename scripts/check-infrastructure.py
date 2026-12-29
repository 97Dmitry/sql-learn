#!/usr/bin/env python3
"""Опыты модуля 15 на новых изолированных узлах. Существующие БД не подключаются."""
import argparse
import signal
import subprocess

from infrastructure import recovery, replication, upgrade
from infrastructure.cluster import fixture
from infrastructure.docker import Docker


SCENARIOS = {"pitr": recovery.run, "switch": replication.run, "upgrade": upgrade.run}


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--static", action="store_true", help="проверить входные данные без Docker")
    mode.add_argument("--run", choices=[*SCENARIOS, "all"], help="запустить на одноразовых узлах")
    args = parser.parse_args()
    seed = fixture()
    if args.static:
        print("Проверен SQL инициализации инфраструктурной лаборатории. Docker не запускался.")
        return
    selected = SCENARIOS if args.run == "all" else {args.run: SCENARIOS[args.run]}
    docker = Docker([18, 17] if "upgrade" in selected else [18])
    for scenario in selected.values():
        scenario(docker, seed)
    print("Проверка завершена. Одноразовые контейнеры удалены.")


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    try:
        main()
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.SubprocessError) as exc:
        raise SystemExit(f"Проверка остановлена: {exc}")
