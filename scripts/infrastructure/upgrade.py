"""15.07. Репетиция логического перехода 17 → 18 с контролем неполного переноса."""
import json
import re
import time

from labs import ROOT, require
from .cluster import check_rights, expect, initialize, sql, stop, system_id
from .docker import SOCKET, UPSTREAM


def sequence_state(node):
    """pg_sequences не показывает is_called. Читаем генераторы без выдачи номера."""
    names = sql(node, """
        SELECT schemaname || '.' || sequencename FROM pg_sequences
        WHERE schemaname IN ('academy','sandbox') ORDER BY 1
    """, admin=True).splitlines()
    require(len(names) == len(set(names)) == 17 and "sandbox.outbox15_id_seq" in names
            and all(re.fullmatch(r"(academy|sandbox)\.[a-z_][a-z_0-9]*", name) for name in names),
            "Неожиданный состав последовательностей")
    return sql(node, "\nUNION ALL\n".join(
        f"SELECT '{name}', last_value, is_called FROM {name}" for name in names
    ) + "\nORDER BY 1", admin=True)


def snapshot(node):
    """Сравниваем значения с повторами, без OID и физического порядка строк."""
    tables = json.loads((ROOT / "trainer/schema.json").read_text(encoding="utf-8"))
    names = sorted(t["name"] for t in tables)
    require(len(set(names)) == len(names) == 17
            and all(re.fullmatch("[a-z_]+", name) for name in names), "Неожиданный список academy")
    expect(node, """
        SELECT tablename FROM pg_tables WHERE schemaname = 'academy' ORDER BY tablename
    """, "\n".join(names))
    rows = sql(node, "\nUNION ALL\n".join(
        f"SELECT '{name}' AS relation, to_jsonb(t)::text FROM academy.{name} t"
        for name in names) + "\nORDER BY 1, 2")
    require(len(rows.split("\n")) == sum(t["count"] for t in tables), "Неверный объём academy")
    columns = sql(node, """
        SELECT c.relname, pg_get_userbyid(c.relowner), a.attnum, a.attname,
               format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated,
               pg_get_expr(d.adbin,d.adrelid)
        FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid
        LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
        WHERE c.relnamespace = 'academy'::regnamespace AND c.relkind = 'r'
              AND a.attnum > 0 AND NOT a.attisdropped ORDER BY 1, 3
    """)
    # В 18 NOT NULL также представлен объектами pg_constraint. Сравниваем через attnotnull.
    keys = sql(node, """
        SELECT conrelid::regclass, conname, pg_get_constraintdef(oid), convalidated
        FROM pg_constraint WHERE connamespace = 'academy'::regnamespace AND contype <> 'n'
        ORDER BY conrelid::regclass::text, conname
    """)
    expect(node, """
        SELECT count(*) FILTER (WHERE contype='p'), count(*) FILTER (WHERE contype='f'),
               bool_and(convalidated)
        FROM pg_constraint WHERE connamespace = 'academy'::regnamespace
    """, "17|21|t")
    indexes = sql(node, """
        SELECT tablename, indexname, indexdef FROM pg_indexes
        WHERE schemaname = 'academy' ORDER BY indexname
    """)
    expect(node, """
        SELECT bool_and(i.indisvalid AND i.indisready) FROM pg_index i JOIN pg_class c
        ON c.oid = i.indrelid WHERE c.relnamespace = 'academy'::regnamespace
    """, "t")
    sequences = sql(node, """
        SELECT schemaname, sequencename, sequenceowner, data_type, start_value, increment_by,
               cache_size, min_value, max_value, cycle
        FROM pg_sequences WHERE schemaname IN ('academy','sandbox') ORDER BY 1,2
    """, admin=True)
    identities = sql(node, """
        SELECT c.oid::regclass, a.attname, a.attidentity,
               pg_get_serial_sequence(c.oid::regclass::text, a.attname)
        FROM pg_class c JOIN pg_attribute a ON c.oid = a.attrelid
        WHERE c.relnamespace IN ('academy'::regnamespace, 'sandbox'::regnamespace)
              AND c.relkind = 'r' AND a.attidentity <> '' AND NOT a.attisdropped
        ORDER BY c.oid::regclass::text, a.attname
    """, admin=True)
    require(len(identities.splitlines()) == 17 and not any(
        line.endswith("|") for line in identities.splitlines()), "Не найдена связь IDENTITY с генератором")
    check_rights(node)
    expect(node, "SELECT id, message FROM sandbox.outbox15 ORDER BY id", "40|первый\n47|второй")
    expect(node, "SELECT last_value, is_called FROM sandbox.outbox15_id_seq", "54|t")
    return {"строки": rows, "поля": columns, "ограничения": keys,
            "индексы": indexes, "параметры генераторов": sequences, "связи IDENTITY": identities,
            "состояние генераторов": sequence_state(node)}


def run(docker, seed):
    print("15.07 · Логический перенос 17 → 18")
    with docker.node("old", major=17) as source, docker.node("new", source=source) as target:
        initialize(source, seed)
        initialize(target)
        require(system_id(source) != system_id(target), "Ожидались независимые кластеры")
        sql(source, """
            CREATE TABLE sandbox.outbox15 (
                id bigint GENERATED ALWAYS AS IDENTITY (START 40 INCREMENT 7 CACHE 1) PRIMARY KEY,
                message text UNIQUE NOT NULL);
            INSERT INTO sandbox.outbox15(message) VALUES ('первый'), ('второй')
        """)
        sql(source, "INSERT INTO sandbox.outbox15(message) VALUES ('первый')", state="23505")

        # Единственные клиенты — команды этого опыта. Настройку по умолчанию можно
        # переопределить: она страхует от случайной записи, но не заменяет изоляцию.
        began = time.monotonic()
        sql(source, "ALTER DATABASE sql_learn SET default_transaction_read_only = on", admin=True)
        expect(source, "SHOW transaction_read_only", "on")
        sql(source, "INSERT INTO sandbox.outbox15(message) VALUES ('закрыто')", state="25006")
        original = snapshot(source)
        print("  17: выданы 40 и 47, после отказа 23505 last_value=54, is_called=true. "
              "Новая запись в режиме чтения отклонена: 25006.")
        dump = target.command("pg_dump", "-h", UPSTREAM, "-U", "sql_admin", "-w", "-Fc", "sql_learn")
        require(dump.startswith(b"PGDMP"), "Не получен архив pg_dump")
        restore = ("pg_restore", "-w", "-h", SOCKET, "-U", "sql_admin", "-d", "sql_learn",
                   "--single-transaction", "--exit-on-error")
        target.command(*restore, data=dump, error='role "sql_student" does not exist')
        expect(target, "SELECT count(*) FROM pg_namespace WHERE nspname IN ('academy','sandbox')",
               "0", admin=True)
        print(f"  Дамп {len(dump)} байт. Без sql_student импорт отклонён, обе схемы отсутствуют.")
        sql(target, seed.roles, admin=True)
        target.command(*restore, data=dump)
        sql(target, "ANALYZE", admin=True)
        restored = snapshot(target)
        for key, expected in original.items():
            require(restored[key] == expected, f"Расхождение после переноса: {key}")
        print(f"  18: совпали строки 17 таблиц academy ({len(original['строки'].splitlines())}), "
              "поля, ограничения (17 PK, 21 FK), индексы и проверенные права sql_student.")
        print("  Совпали параметры, связи и состояние 17 генераторов в academy и sandbox. "
              "В outbox15 ключи 40 и 47, last_value=54, is_called=true.")
        stop(source)
        source.fence()
        expect(target, "SHOW transaction_read_only", "off")
        expect(target, "INSERT INTO sandbox.outbox15(message) VALUES ('третий') RETURNING id", "61")
        expect(target, "SELECT id, message FROM sandbox.outbox15 ORDER BY id",
               "40|первый\n47|второй\n61|третий")
        print(f"  Старый узел остановлен. После 40 и 47 выдан 61 (54 израсходован при отказе). "
              f"От закрытия записи до приёмки: {time.monotonic() - began:.3f} с.")
