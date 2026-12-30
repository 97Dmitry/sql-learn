"""Привязка локальных сверок к полным условиям практик и набору данных."""
import hashlib
import json
import re


def unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("offline.json: повтор ключа")
    return result


def validate_rule(key, rule, *, part=False):
    def require(ok):
        if not ok:
            raise ValueError(f"offline.json: неверный контракт выдачи {key}")

    def unique(values, valid):
        return (isinstance(values, list) and values and all(map(valid, values))
                and len(set(values)) == len(values))

    def is_hash(value):
        return isinstance(value, str) and re.fullmatch("[a-f0-9]{64}", value)

    require(isinstance(rule, dict))
    fields = {"columns", "bags", "count"}
    if part:
        fields.add("label")
        label = rule.get("label")
        require(isinstance(label, str) and label and label == label.strip() and label.isprintable())
    if "keys" in rule:
        fields.update(("keys", "orders"))
    if "decimal" in rule:
        fields.add("decimal")
    require(set(rule) == fields)
    require(type(rule["count"]) is int and 0 <= rule["count"] <= 500)
    require(unique(rule["bags"], is_hash))
    if "keys" in rule:
        require(unique(rule["orders"], is_hash))
        require(len(rule["bags"]) == 1 or len(rule["orders"]) == 1)
    require(unique(rule["columns"], lambda c: isinstance(c, str) and re.fullmatch("[a-z][a-z0-9_]*", c)))
    for name in ("keys", "decimal"):
        if name in rule:
            require(unique(rule[name], lambda i: type(i) is int and 0 <= i < len(rule["columns"])))


def digest(data):
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    return hashlib.sha256(text.encode()).hexdigest()


def practice_digest(practice, checks, parts):
    # A condition may refer to an earlier, entirely manual task.
    tasks = [[t["id"], t["block"], t["text"], checks.get(t["id"]), parts.get(t["id"])]
             for t in practice["tasks"]]
    return digest([practice["id"], practice["intro"], practice["blockIntros"], tasks])


def attach(practices, init, policy, text, *, preview=None):
    manifest = json.loads(text, object_pairs_hook=unique_keys)
    if (not isinstance(manifest, dict) or set(manifest) != {"init", "practices", "checks", "parts", "policy"}
            or not all(isinstance(manifest[k], dict) for k in ("practices", "checks", "parts"))):
        raise ValueError("offline.json: проверьте структуру манифеста")
    if manifest["init"] != hashlib.sha256(init.encode()).hexdigest():
        raise ValueError("offline.json: изменились данные, перепроверьте все выдачи")

    checks, parts = manifest["checks"], manifest["parts"]
    tasks = {t["id"]: (p, t) for p in practices for t in p["tasks"]}
    if (len({p["id"] for p in practices}) != len(practices)
            or len(tasks) != sum(len(p["tasks"]) for p in practices)):
        raise ValueError("offline.json: повтор ID практики или задания")
    covered = checks.keys() | parts.keys()
    if (not checks or not parts or checks.keys() & parts.keys() or not covered <= tasks.keys()
            or any(k.startswith("15.08.") for k in checks)):
        raise ValueError("offline.json: проверьте ID и режимы сверки заданий")
    for key, rule in checks.items():
        validate_rule(key, rule)
    project = []
    for key, group in sorted(parts.items()):
        if not isinstance(group, list) or not group:
            raise ValueError(f"offline.json: нет выдач {key}")
        for rule in group:
            validate_rule(key, rule, part=True)
        labels = [rule["label"] for rule in group]
        if len(set(labels)) != len(labels):
            raise ValueError(f"offline.json: повтор названия выдачи {key}")
        if key.startswith("15.08."):
            practice, task = tasks[key]
            block = task["block"]
            project.append([key, practice["intro"], block, practice["blockIntros"].get(block, ""),
                            task["text"], labels])
    if manifest["policy"] != digest([policy, project]):
        raise ValueError("offline.json: изменились правила итоговой работы или её выдачи")

    expected = {p["id"]: practice_digest(p, checks, parts) for p in practices
                if any(t["id"] in covered for t in p["tasks"])}
    if preview is not None:
        if preview not in expected:
            raise ValueError(f"offline.json: нет выдач для практики {preview}")
        print(f"{preview}: {expected[preview]}")
        return
    changed = [key for key in sorted(expected.keys() | manifest["practices"].keys())
               if key not in expected or expected[key] != manifest["practices"].get(key)]
    if changed:
        raise ValueError(f"offline.json: перепроверьте условия и результаты практик {', '.join(changed)}")

    for key, rule in checks.items():
        tasks[key][1]["check"] = rule
    for key, group in parts.items():
        tasks[key][1]["parts"] = group
    results = len(checks) + sum(map(len, parts.values()))
    print(f"Локальная сверка. Заданий: {len(covered)}, результатов: {results}, практик: {len(expected)}.")
