#!/usr/bin/env python3
"""Лабораторные опыты PostgreSQL 18. Запись только с --sandbox на своём одноразовом стенде."""
import argparse
import asyncio
import subprocess

from labs import capstone, concurrency, events, measurements, operations, programming, require, reviewed_blocks, storage
from labs.session import session, verify_container


async def check_empty(observer, a, b):
    # Незавершённая транзакция в A/B может скрывать объекты от третьего сеанса.
    _, result = await observer(f"""
        SELECT NOT EXISTS (SELECT FROM pg_class WHERE relnamespace = 'sandbox'::regnamespace)
           AND NOT EXISTS (SELECT FROM pg_proc WHERE pronamespace = 'sandbox'::regnamespace)
           AND NOT EXISTS (SELECT FROM pg_type WHERE typnamespace = 'sandbox'::regnamespace)
           AND (SELECT count(*) FROM pg_stat_activity
                WHERE pid IN ({a.pid},{b.pid}) AND state='idle' AND xact_start IS NULL) = 2
           AND NOT EXISTS (SELECT FROM pg_stat_activity WHERE datname=current_database()
                           AND usename=current_user AND backend_type='client backend'
                           AND pid NOT IN ({a.pid},{b.pid},pg_backend_pid()));
    """, None)
    require(result == ["t"], "В sandbox есть объекты, незавершённые транзакции или другой клиент. "
                             "Нужен отдельный чистый стенд; существующие объекты не удаляются.")


async def main(*, sandbox):
    blocks = reviewed_blocks()
    if not sandbox:
        print(f"Проверены отпечатки {len(blocks)} фрагментов. SQL опытов не выполнялся.")
        return

    target = verify_container()
    async with session(target, "A") as a, session(target, "B") as b, session(target, "observer") as observer:
        require(len({a.pid, b.pid, observer.pid}) == 3, "Нужны три независимых сеанса")
        await check_empty(observer, a, b)
        print(f"sql_student: A={a.pid}, B={b.pid}, наблюдатель={observer.pid} (только чтение)")
        await storage.changes(a, blocks)
        await check_empty(observer, a, b)
        await storage.constraints(a, blocks)
        await check_empty(observer, a, b)
        await concurrency.run(a, b, observer, blocks)
        await check_empty(observer, a, b)
        await events.prepare(a, blocks)
        await measurements.run(a, blocks)
        await events.controls(a, blocks)
        await check_empty(observer, a, b)
        await programming.run(a, b, blocks)
        await check_empty(observer, a, b)
        await operations.run(a, observer, blocks)
        await check_empty(observer, a, b)
        await capstone.run(a, b, observer, blocks)
        await check_empty(observer, a, b)
    print("Проверка завершена, в sandbox нет таблиц, функций и типов.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--static", action="store_true", help="сверить отпечатки без Docker и подключения к БД")
    mode.add_argument("--sandbox", action="store_true",
                      help="выполнить DDL и DML в пустой sandbox одноразового стенда")
    args = parser.parse_args()
    try:
        asyncio.run(main(sandbox=args.sandbox))
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.SubprocessError, asyncio.TimeoutError) as exc:
        raise SystemExit(f"Проверка остановлена: {exc}")
