"""Проверка двух представлений практики без доступа к работам и без записи файлов."""
import hashlib
import json
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

CATALOG = runpy.run_path(str(Path(__file__).with_name("check-catalog.py")))
GEN, BUILD = CATALOG["GEN"], CATALOG["BUILD"]
OFFLINE = runpy.run_path(str(Path(__file__).with_name("offline.py")))
PATH = CATALOG["COURSE"] / "module-02/lesson-01-test/practices/practice-01.md"
SOURCE = """# Практика

## Контекст
Первая строка
и продолжение.

## Правила сдачи
Оставь пояснение.

## Контракт результата
Сохрани пробелы в `a  b`.

## Блок A. Даты
Для обеих задач
укажи пояс.

- [ ] 1. Первая
  задача с продолжением.
- [ ] 2. Вторая задача.

## Блок B. Числа
- [ ] 3. Третья задача.

## Оценка
Проверь границы.

## Дополнительное требование
Приведи источник.
"""


class PracticeTest(unittest.TestCase):
    def check(self, source):
        with patch.object(Path, "read_text", return_value=source):
            return CATALOG["check_practice"](PATH, source, "02.01")

    def test_every_instruction_keeps_its_scope(self):
        self.assertEqual(self.check(SOURCE), 3)
        parsed = GEN["parse"](SOURCE)
        self.assertIn("## Дополнительное требование\nПриведи источник.", parsed["intro"])
        self.assertEqual(parsed["blockIntros"], {"Блок A. Даты": "Для обеих задач\nукажи пояс."})
        self.assertEqual(parsed["items"][1], ("task", ("1", "Первая задача с продолжением.")))

    def test_author_template_can_be_used_as_a_practice(self):
        template = CATALOG["COURSE"] / "templates/practice-template.md"
        self.assertGreater(self.check(template.read_text(encoding="utf-8")), 0)

    def test_wrapping_keeps_inline_code_intact(self):
        literal = "`'пробел  внутри и в конце '`"
        source = SOURCE.replace("Вторая задача.", "Сравни " * 12 + literal + ".")
        self.assertEqual(self.check(source), 3)
        template = GEN["render"](GEN["parse"](source), PATH, CATALOG["ROOT"])
        self.assertIn("--   " + literal + ".", template.splitlines())

    def test_offline_rule_depends_on_applicable_instructions(self):
        with patch.object(Path, "read_text", return_value=SOURCE):
            practice = BUILD["practice"](PATH, "02.01")
        task, report, manual = practice["tasks"]
        block = task["block"]
        rule = {"columns": ["id"], "count": 1, "bags": ["0" * 64]}
        labels = ["Утро", "Вечер"]
        manifest = {"checks": {task["id"]: rule},
                    "parts": {report["id"]: [dict(rule, label=label) for label in labels]},
                    "policy": OFFLINE["digest"](["Политика", []]),
                    "init": hashlib.sha256(b"seed").hexdigest()}
        digest = OFFLINE["practice_digest"](practice, manifest["checks"], manifest["parts"])
        manifest["practices"] = {practice["id"]: digest}

        def attach(init="seed", policy="Политика", **options):
            BUILD["attach"]([practice], init, policy, json.dumps(manifest), **options)

        with patch("builtins.print") as out:
            attach(preview=practice["id"])
            out.assert_called_once_with(f"{practice['id']}: {digest}")
            self.assertNotIn("check", task)
            attach()
        self.assertEqual(task["check"], rule)
        self.assertNotIn("check", report)
        self.assertEqual([part["label"] for part in report["parts"]], labels)
        self.assertNotIn("parts", manual)
        for data, key in ((practice, "intro"), (practice["blockIntros"], block),
                          (task, "block"), (task, "text"), (report, "text"), (manual, "text")):
            with self.subTest(key=key), patch.dict(data, {key: "Изменено"}):
                with self.assertRaisesRegex(ValueError, "offline.json.*02.01.01"):
                    attach()
        for params in ({"init": "new"}, {"policy": "Другая политика"}, {"preview": "00.00.00"}):
            with self.assertRaisesRegex(ValueError, "offline.json"):
                attach(**params)
        for key in (report["id"], "00.00.00.00"):
            with patch.dict(manifest["checks"], {key: rule}), self.assertRaisesRegex(ValueError, "offline.json"):
                attach()
        with patch.dict(rule, {"count": 2}), self.assertRaisesRegex(ValueError, "offline.json.*02.01.01"):
            attach()
        group = manifest["parts"][report["id"]]
        for bad in ([], group[::-1], [group[0]] * 2, [dict(group[0], label=" "), group[1]]):
            with patch.dict(manifest["parts"], {report["id"]: bad}), self.assertRaisesRegex(ValueError, "offline.json"):
                attach()
        for practices in ([practice, practice], [dict(practice, tasks=[task, report, task])]):
            with self.assertRaisesRegex(ValueError, "повтор ID"):
                BUILD["attach"](practices, "seed", "Политика", json.dumps(manifest))

    def test_project_outputs_are_bound_to_policy_and_labels(self):
        with patch.object(Path, "read_text", return_value=SOURCE):
            single = BUILD["practice"](PATH, "02.01")
            project = BUILD["practice"](PATH, "15.08")
        task = project["tasks"][0]
        block = task["block"]
        rule = {"columns": ["id"], "count": 2, "bags": ["a" * 64]}
        checks = {single["tasks"][0]["id"]: rule}
        parts = {task["id"]: [dict(rule, label="На начало месяца")]}
        context = [task["id"], project["intro"], block, project["blockIntros"][block],
                   task["text"], ["На начало месяца"]]
        manifest = {"init": hashlib.sha256(b"seed").hexdigest(),
                    "policy": OFFLINE["digest"](["Политика", [context]]),
                    "checks": checks, "parts": parts, "practices": {}}

        def attach(policy="Политика"):
            # Even a new practice digest must not bypass the independent project policy.
            practices = [single, project]
            manifest["practices"] = {p["id"]: OFFLINE["practice_digest"](p, checks, parts) for p in practices}
            BUILD["attach"](practices, "seed", policy, json.dumps(manifest))

        with patch("builtins.print"):
            attach()
        self.assertEqual(task["parts"], parts[task["id"]])
        with self.assertRaisesRegex(ValueError, "итоговой работы"):
            attach("Новая политика")
        with patch.dict(parts[task["id"]][0], label="На конец месяца"), self.assertRaisesRegex(ValueError, "итоговой работы"):
            attach()
        with patch.dict(task, text="Другая дата"), self.assertRaisesRegex(ValueError, "итоговой работы"):
            attach()
        with patch.dict(checks, {project["tasks"][1]["id"]: rule}), self.assertRaisesRegex(ValueError, "режимы"):
            attach()

    def test_bad_result_contracts(self):
        h = "a" * 64
        other = "b" * 64
        rule = {"columns": ["id", "total"], "count": 2, "bags": [h], "keys": [0], "orders": [h], "decimal": [1]}
        validate = OFFLINE["validate_rule"]
        validate("task", rule)
        validate("task", rule | {"orders": [h, other]})
        validate("task", rule | {"bags": [h, other]})
        for key in ("keys", "orders"):
            with self.assertRaisesRegex(ValueError, "offline.json"):
                validate("task", {k: v for k, v in rule.items() if k != key})
        for bad in ({"count": False}, {"count": 501}, {"count": 1.5}, {"columns": "id"},
                    {"columns": ["id", "id"]}, {"bags": [h, h]}, {"bags": ["x"*64]}, {"bags": h},
                    {"keys": []}, {"orders": []}, {"keys": [True]}, {"keys": [0, 0]}, {"keys": [2]},
                    {"orders": [h, h]}, {"orders": h}, {"bags": [h, other], "orders": [h, other]},
                    {"decimal": [-1]}, {"decimal": [1, 1]}, {"decimal": []}, {"decimal": "1"},
                    {"rows": [["x"]]}, {"sql": "x"}, {"label": "x"}):
            with self.subTest(bad=bad), self.assertRaisesRegex(ValueError, "offline.json"):
                validate("task", rule | bad)
        with self.assertRaisesRegex(ValueError, "повтор ключа"):
            BUILD["attach"]([], "", "", '{"checks":{"id":1,"id":2}}')

    def test_ambiguous_or_incomplete_assignment(self):
        for wrong in ("задача без отступа", "\n  текст после разрыва", "  - [ ] 2. Ещё одна",
                      "## Блок A. Даты", "## Блок X\n## Блок Y", "- [ ] 2. "):
            with self.subTest(wrong=wrong), self.assertRaises(GEN["ParseError"]):
                GEN["parse"](SOURCE.replace("  задача с продолжением.", wrong))
        with self.assertRaises(GEN["ParseError"]):
            GEN["parse"](SOURCE.replace("## Блок A. Даты", "## Раздел"))

    def test_common_sections_are_required_once(self):
        for wrong in ("## Указания", "## Контекст\nДругой\n\n## Контекст", "## Контекст\n\n## Указания"):
            with self.subTest(wrong=wrong), self.assertRaises(ValueError):
                self.check(SOURCE.replace("## Контекст", wrong))

    def test_checked_tasks_cannot_be_bundled(self):
        with patch.object(Path, "read_text", return_value=SOURCE.replace("[ ]", "[x]")):
            with self.assertRaises(ValueError):
                BUILD["practice"](PATH, "02.01")


if __name__ == "__main__":
    unittest.main()
