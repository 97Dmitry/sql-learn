"""Управление PostgreSQL только внутри одноразового узла. Собственные роли и SQL курса."""
import hashlib
import json
import re
import time
from dataclasses import dataclass

from labs import ROOT, require
from .docker import SOCKET


DATA = "/tmp/cluster"
LOG = "/tmp/server.log"


@dataclass(frozen=True)
class Seed:
    full: str
    roles: str


def fixture():
    """Проверяем те же байты, которые войдут в psql, до создания контейнера."""
    files = sorted((ROOT / "db/init").glob("*.sql"))
    require(len(files) == 7 and files[0].name == "00-roles.sql"
            and all(p.is_file() and p.resolve() == p for p in files),
            "Проверьте состав db/init")
    parts = [p.read_text(encoding="utf-8").strip() for p in files]
    sql = "\n\n".join(parts) + "\n"
    expected = json.loads((ROOT / "trainer/offline.json").read_text(encoding="utf-8"))["init"]
    require(hashlib.sha256(sql.encode()).hexdigest() == expected
            and not re.search(r"(?m)^\s*\\", sql), "SQL инициализации не совпадает с проверенным")
    return Seed(sql, parts[0])


def sql(node, text, *, admin=False, database="sql_learn", state=None):
    user = "sql_admin" if admin else "sql_student"
    error = rf"ERROR:\s+{re.escape(state)}:" if state else None
    return node.command("psql", "-XAtqw", "-h", SOCKET, "-U", user, "-d", database,
                        "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose",
                        data=(text + "\n").encode(), error=error).decode().strip()


def expect(node, text, expected, **options):
    actual = sql(node, text, **options)
    require(actual == expected, f"{node.name}: ожидалось {expected!r}, получено {actual[:180]!r}")


def wait(node, condition, purpose):
    """Условие проверяется на новом снимке с ограничением ожидания."""
    deadline = time.monotonic() + 20
    while sql(node, "SELECT " + condition, admin=True) != "t":
        require(time.monotonic() < deadline, f"{node.name}: не дождались: {purpose}")
        time.sleep(0.1)


def configure(node, options):
    node.command("tee", "-a", DATA + "/postgresql.conf", data=("\n" + options + "\n").encode())


def start(node):
    try:
        node.command("pg_ctl", "-D", DATA, "-l", LOG, "-w", "-t", "30", "start")
    except RuntimeError as exc:
        log = node.command("tail", "-n", "10", LOG).decode(errors="replace")
        raise RuntimeError(f"{exc}\n{log}") from exc
    version = sql(node, "SHOW server_version", admin=True, database="postgres")
    require(version.startswith(f"{node.major}."), f"Неожиданная версия: {version}")
    print(f"  {node.name.rsplit('-', 1)[1]}: PostgreSQL {version.split()[0]}")


def stop(node):
    node.command("pg_ctl", "-D", DATA, "-m", "fast", "-w", "-t", "30", "stop")


def initialize(node, seed=None, extra=""):
    # trust допустим только внутри этой группы: сокеты не публикуются, TCP выключен.
    node.command("initdb", "-D", DATA, "-U", "sql_admin", "--encoding=UTF8", "--locale=C",
                 "--auth-local=trust", "--auth-host=reject")
    configure(node, f"""
        listen_addresses = ''
        unix_socket_directories = '{SOCKET}'
        timezone = 'UTC'
        log_timezone = 'UTC'
        shared_buffers = '16MB'
        wal_level = replica
        synchronous_commit = on
        synchronous_standby_names = ''
        hot_standby = on
        statement_timeout = '15s'
        lock_timeout = '5s'
        {extra}
    """)
    start(node)
    sql(node, "CREATE DATABASE sql_learn", admin=True, database="postgres")
    if seed is not None:
        sql(node, seed.full, admin=True)
        check_rights(node)


def check_rights(node):
    expect(node, """
        SELECT current_user, NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls),
               has_schema_privilege('sandbox','USAGE') AND has_schema_privilege('sandbox','CREATE'),
               NOT has_schema_privilege('public','CREATE'),
               has_schema_privilege('academy','USAGE') AND NOT has_schema_privilege('academy','CREATE'),
               (SELECT count(*) = 17 AND bool_and(has_table_privilege(oid,'SELECT')
                       AND NOT has_table_privilege(oid,'DELETE,TRUNCATE,TRIGGER')
                       AND NOT has_any_column_privilege(oid,'INSERT,UPDATE,REFERENCES'))
                FROM pg_class WHERE relnamespace = 'academy'::regnamespace AND relkind = 'r')
        FROM pg_roles WHERE rolname = current_user
    """, "sql_student|t|t|t|t|t")


def system_id(node):
    identifier = sql(node, "SELECT system_identifier FROM pg_control_system()", admin=True)
    require(identifier.isdecimal(), "Не определён идентификатор кластера")
    return identifier


def timeline(node):
    name = sql(node, "SELECT pg_walfile_name(pg_current_wal_insert_lsn())", admin=True)
    require(re.fullmatch("[0-9A-F]{24}", name), "Ожидалось имя сегмента WAL")
    return int(name[:8], 16)


def markers(node):
    sql(node, """
        CREATE TABLE sandbox.log15 (id integer PRIMARY KEY, event text NOT NULL);
        INSERT INTO sandbox.log15 VALUES (1, 'original');
    """)


def entries(node):
    return sql(node, "SELECT id, event FROM sandbox.log15 ORDER BY id")


def basebackup(node, directory, *, host=SOCKET, standby=False):
    node.command("pg_basebackup", "-h", host, "-U", "sql_stream", "-w", "-D", directory,
                 "-X", "stream", "--checkpoint=fast", *(["-R"] if standby else []))
    node.command("pg_verifybackup", directory)
