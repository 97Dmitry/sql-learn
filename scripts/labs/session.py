"""Только локальный одноразовый Compose, три независимых клиента psql."""
import asyncio
import json
import os
import re
import subprocess
from contextlib import asynccontextmanager

from . import ROOT, require


CONTAINER = "sql-learn-verify-postgres"


def docker_environment():
    """Зафиксировать локальный сокет для inspect и всех трёх exec."""
    host = os.getenv("DOCKER_HOST")
    if not host or os.getenv("DOCKER_CONTEXT"):
        host = subprocess.check_output(
            ["docker", "context", "inspect", "--format", "{{.Endpoints.docker.Host}}"],
            timeout=10, text=True).strip()
    require(host.startswith(("unix:///", "npipe:////./pipe/")) and not any(c in host for c in "\r\n?#!"),
            "Нужен локальный Docker через Unix-сокет или именованный канал")
    env = os.environ.copy()
    for key in ("DOCKER_CONTEXT", "DOCKER_TLS", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH"):
        env.pop(key, None)
    env["DOCKER_HOST"] = host
    return env


def verify_container():
    require(os.getenv("COURSE_CONTAINER", CONTAINER) == CONTAINER,
            f"Разрешён только {CONTAINER}")
    env = docker_environment()
    info, = json.loads(subprocess.check_output(
        ["docker", "inspect", "--type=container", CONTAINER], timeout=10, env=env))
    labels = info["Config"]["Labels"]
    mounts = info["Mounts"]
    require(re.fullmatch("[0-9a-f]{64}", info["Id"]) and info["Name"] == "/" + CONTAINER
            and info["Config"]["Image"] == "postgres:18"
            and labels.get("com.docker.compose.project") == "sql-learn-verify"
            and labels.get("com.docker.compose.service") == "postgres"
            and labels.get("com.docker.compose.project.config_files") == str(ROOT / "infra/verify.compose.yml")
            and info["State"].get("Health", {}).get("Status") == "healthy"
            and info["HostConfig"]["NetworkMode"] == "none"
            and info["HostConfig"]["Tmpfs"] == {"/var/lib/postgresql": ""}
            and len(mounts) == 1 and mounts[0]["Type"] == "bind" and not mounts[0]["RW"]
            and mounts[0]["Source"] == str(ROOT / "db/init")
            and mounts[0]["Destination"] == "/docker-entrypoint-initdb.d",
            "Контейнер не соответствует одноразовому infra/verify.compose.yml")
    return info["Id"], env  # Не разрешать имя заново между проверкой и открытием сеансов.


class Session:
    def __init__(self, proc, name):
        self.proc = proc
        self.name = name
        self.pid = None
        # docker exec передаёт stderr независимо от stdout. Только stdout задаёт границы шагов.
        self.diagnostics = asyncio.create_task(proc.stderr.read())

    async def preflight(self):
        read_only = "on" if self.name == "observer" else "off"
        _, output = await self(f"""
            SELECT pg_backend_pid(), current_database() = 'sql_learn' AND current_user = 'sql_student'
               AND session_user = current_user AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
               AND NOT rolreplication AND NOT rolbypassrls
               AND current_setting('server_version_num')::int / 10000 = 18
               AND current_setting('transaction_read_only') = '{read_only}'
               AND current_setting('application_name') = 'course-{self.name}'
               AND current_setting('TimeZone') = 'UTC'
               AND inet_client_addr() IS NULL AND has_schema_privilege('sandbox','CREATE')
               AND NOT has_schema_privilege('academy','CREATE')
               AND NOT has_schema_privilege('public','CREATE')
               AND NOT EXISTS (SELECT FROM pg_class WHERE relnamespace = 'academy'::regnamespace
                               AND has_table_privilege(oid,'INSERT,UPDATE,DELETE,TRUNCATE'))
            FROM pg_roles WHERE rolname = current_user;
        """, None, count=1)
        pid, valid = output[0].split("|")
        require(valid == "t", f"Проверка роли и параметров подключения {self.name} не пройдена")
        self.pid = int(pid)

    async def __call__(self, sql, rows="", *, count=None, state="00000", ordered=True, copy=None):
        """Ожидаемая ошибка — одна команда. Ошибки многошаговой подготовки всегда прерывают psql."""
        states = (state,) if isinstance(state, str) else state
        stop = "on" if states == ("00000",) else "off"
        description = f"{self.name}: {sql.strip()[:96]}"
        self.proc.stdin.write(f"\\set ON_ERROR_STOP {stop}\n{sql}\n".encode())
        if copy is not None:
            # Только данные, порождённые тестом, без файлов, программ и метакоманд.
            for chunk in copy:
                self.proc.stdin.write(chunk)
                await self.proc.stdin.drain()
            self.proc.stdin.write(b"\\.\n")
        self.proc.stdin.write(b"\\echo END_STEP :SQLSTATE :ROW_COUNT\n")
        await self.proc.stdin.drain()
        output = []
        while True:
            line = await asyncio.wait_for(self.proc.stdout.readline(), 20)
            if not line:
                errors = (await asyncio.wait_for(self.diagnostics, 5)).decode(errors="replace")
                tail = "\n".join(errors.splitlines()[-6:])
                raise RuntimeError(f"psql завершился на {description}: {output[:8]}\n{tail}")
            text = line.decode().rstrip("\r\n")
            if text.startswith("END_STEP "):
                break
            output.append(text)
        _, actual, affected = text.split()
        require(actual in states and (count is None or str(count) == affected),
                f"{description}: ожидались {state}, строк {count}; получено {text}: {output[:8]}")
        if actual == "00000" and rows is not None:
            expected = rows.splitlines()
            match = output == expected if ordered else sorted(output) == sorted(expected)
            require(match, f"{description}: ожидалось {expected[:8]}, получено {output[:8]}")
        return actual, output

    async def reject(self, sql, state, *, copy=None):
        """Одна ожидаемая ошибка внутри уже открытой транзакции."""
        await self("SAVEPOINT bad_input;")
        await self(sql, state=state, copy=copy)
        await self("ROLLBACK TO bad_input; RELEASE bad_input;")

    async def close(self):
        self.proc.stdin.close()
        try:
            await asyncio.wait_for(self.proc.wait(), 5)
        except asyncio.TimeoutError:
            self.proc.kill()
            await self.proc.wait()
            raise
        finally:
            self.diagnostics.cancel()


@asynccontextmanager
async def session(target, name):
    require(name in ("A", "B", "observer"), "Неизвестное назначение сеанса")
    container, env = target
    options = ("-c search_path=pg_catalog -c TimeZone=UTC -c statement_timeout=15s "
               "-c lock_timeout=5s -c idle_in_transaction_session_timeout=30s")
    if name == "observer":
        options += " -c default_transaction_read_only=on"
    proc = await asyncio.create_subprocess_exec(
        "docker", "exec", "-i", "--user", "postgres", "-e", "LC_ALL=C", "-e", "PGCLIENTENCODING=UTF8",
        "-e", f"PGAPPNAME=course-{name}", "-e", f"PGOPTIONS={options}",
        container, "psql", "-XAtqw", "-P", "null=∅", "-v", "ON_ERROR_STOP=on",
        "-h", "/var/run/postgresql", "-p", "5432", "-U", "sql_student", "-d", "sql_learn",
        stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=env)
    client = Session(proc, name)
    try:
        await client.preflight()
        yield client
    finally:
        await client.close()
