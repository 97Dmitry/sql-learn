"""Проверка двух представлений практики без доступа к работам и без записи файлов."""
import hashlib
import json
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

CATALOG = runpy.run_path(str(Path(__file__).with_name("check-catalog.py")))
GEN, BUILD = CATALOG["GEN"], CATALOG["BUILD"]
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
        modules = [{"lessons": [{"practices": [practice]}]}]
        task = practice["tasks"][0]
        block = task["block"]
        inputs = [[task["id"], practice["intro"], block, practice["blockIntros"][block], task["text"]]]
        texts = json.dumps(inputs, ensure_ascii=False, separators=(",", ":"))
        rule = {"columns": ["id"], "count": 1, "bags": ["0" * 64]}
        report = practice["tasks"][1]
        labels = ["Утро", "Вечер"]
        spec = ["Политика", [[report["id"], practice["intro"], block, practice["blockIntros"][block],
                              report["text"], labels]]]
        manifest = {"checks": {task["id"]: rule},
                    "parts": {report["id"]: [dict(rule, label=label) for label in labels]},
                    "policy": hashlib.sha256(json.dumps(spec, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest(),
                    "init": hashlib.sha256(b"seed").hexdigest(),
                    "tasks": hashlib.sha256(texts.encode()).hexdigest()}
        with patch.object(Path, "read_text", return_value=json.dumps(manifest)):
            with patch("builtins.print"):
                BUILD["add_offline_checks"](modules, "seed", "Политика")
            self.assertIn("check", task)
            self.assertNotIn("check", report)
            self.assertEqual([part["label"] for part in report["parts"]], labels)
            for data, key in ((practice, "intro"), (practice["blockIntros"], block),
                              (task, "block"), (task, "text"), (report, "text")):
                with self.subTest(key=key), patch.dict(data, {key: "Изменено"}):
                    with self.assertRaisesRegex(ValueError, "offline.json"):
                        BUILD["add_offline_checks"](modules, "seed", "Политика")
            with self.assertRaisesRegex(ValueError, "offline.json"):
                BUILD["add_offline_checks"](modules, "seed", "Другая политика")
        group = manifest["parts"][report["id"]]
        for bad in ([], group[::-1], [group[0]] * 2, [dict(group[0], label=" "), group[1]]):
            with patch.dict(manifest["parts"], {report["id"]: bad}):
                with patch.object(Path, "read_text", return_value=json.dumps(manifest)):
                    with self.assertRaisesRegex(ValueError, "offline.json"):
                        BUILD["add_offline_checks"](modules, "seed", "Политика")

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
