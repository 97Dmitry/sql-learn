"""Проверка охвата частей ответа на вымышленном каталоге без SQL и файлов курса."""
from copy import deepcopy
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

compile_plans = runpy.run_path(str(Path(__file__).with_name("variants.py")))["compile_plans"]
LESSON = "17.01"
REPORT, EXPERIENCE = "17.01.01.01", "17.01.01.02"


def rule(mark):
    return {"columns": ["id"], "count": 1, "bags": [mark * 64]}


def check(label):
    return {"label": label, "steps": [[rule(mark)] for mark in "abc"]}


class VariantsTest(unittest.TestCase):
    def setUp(self):
        self.files = {"1.sql": "first", "2.sql": "second", "events.ts": "events", "warmup.ts": "warmup"}
        reads = patch.object(Path, "read_text", autospec=True, side_effect=lambda path, **kw: self.files[path.name])
        reads.start()
        self.addCleanup(reads.stop)
        labels = ["До начала смены", "После смены"]
        self.report = {"id": REPORT, "block": "A", "text": "Сравни две выборки.",
                       "parts": [dict(rule("a"), label=label) for label in labels]}
        self.experience = {"id": EXPERIENCE, "block": "A", "text": "Проверь откат и объясни результат."}
        self.practice = {"intro": "Сохрани повторы.", "blockIntros": {"A": "Используй UTC."},
                         "tasks": [self.report, self.experience]}
        self.lesson = {"id": LESSON, "title": "Смена", "practices": [self.practice]}
        self.topic = {"normal": "Добавь запись.", "edge": "Повтори ключ.", "question": "Что изменилось?",
                      "counter": "Откат отменил обе вставки."}
        self.checks = [check(label) for label in labels]
        self.tasks = {"warmup": {"checks": [check("Разминка")]}, REPORT: {"checks": self.checks},
                      EXPERIENCE: {"lab": "Сверь ключи после отката.", "questions": ["Какие строки остались?"]}}
        self.source = {"topics": {LESSON: self.topic}, "tasks": self.tasks}
        _, self.coverage, _ = self.build()

    def build(self, coverage=None, init="seed"):
        # Компилятор добавляет планы в задания. Каждый запуск получает чистый каталог.
        self.catalog = deepcopy([{"lessons": [self.lesson]}])
        return compile_plans(self.catalog, init, self.source, coverage)

    def test_inventory_includes_warmup_and_all_parts(self):
        warmup, locked, totals = self.build(self.coverage)
        self.assertEqual(set(locked), {"warmup", REPORT, EXPERIENCE})
        self.assertEqual(warmup["version"], locked["warmup"][0])
        self.assertEqual(totals["17"], [2, 2, 1, 1])
        practice = self.catalog[0]["lessons"][0]["practices"][0]
        report, experience = [task["trials"]["parts"] for task in practice["tasks"]]
        self.assertEqual([p["label"] for p in report], ["До начала смены", "После смены"])
        self.assertEqual([len(p["inputs"]) for p in report], [3, 3])
        self.assertEqual([p["kind"] for p in experience], ["lab", "reason"])
        self.assertEqual([len(p["inputs"]) for p in experience], [2, 2])

    def test_inventory_matches_ids_even_if_count_is_unchanged(self):
        for key in ("warmup", REPORT, EXPERIENCE):
            with self.subTest(key=key), patch.dict(self.tasks), self.assertRaisesRegex(ValueError, key):
                del self.tasks[key]
                self.build()
        for key in (REPORT, "17.01.01.03"):
            with self.subTest(key=key), patch.dict(self.experience, id=key), self.assertRaisesRegex(ValueError, key):
                self.build()
        with patch.dict(self.source, topics={}), self.assertRaisesRegex(ValueError, "урок"):
            self.build()

    def test_original_parts_cannot_be_removed_reordered_or_replaced(self):
        changed = deepcopy(self.checks)
        changed[1]["steps"][0] = [rule("f")]
        for checks in (self.checks[:1], self.checks[::-1], changed):
            with self.subTest(checks=checks), patch.dict(self.tasks[REPORT], checks=checks):
                with self.assertRaisesRegex(ValueError, REPORT):
                    self.build()

    def test_each_input_needs_a_criterion(self):
        for index in range(3):
            steps = deepcopy(self.checks[1]["steps"])
            steps[index] = []
            with self.subTest(index=index), patch.dict(self.checks[1], steps=steps):
                with self.assertRaisesRegex(ValueError, REPORT):
                    self.build()
        for field in ("lab", "questions"):
            with self.subTest(field=field), patch.dict(self.tasks[EXPERIENCE]):
                del self.tasks[EXPERIENCE][field]
                with self.assertRaisesRegex(ValueError, EXPERIENCE):
                    self.build(self.coverage)

    def test_coverage_includes_parts_beyond_original_checks(self):
        extra = check("Дополнительная дата")
        self.checks.append(extra)
        _, locked, _ = self.build()
        for replacement in ([], [check("Другая дата")]):
            self.checks[2:] = replacement
            with self.subTest(replacement=replacement), self.assertRaisesRegex(ValueError, REPORT):
                self.build(locked)

    def test_incomplete_or_duplicate_parts_are_rejected_without_coverage(self):
        for override in ({"normal": ""}, {"edge": " "}, {"counter": ""}):
            with self.subTest(override=override), patch.dict(self.tasks[EXPERIENCE], topic=override):
                with self.assertRaisesRegex(ValueError, EXPERIENCE):
                    self.build()
        self.checks.append(check(self.checks[0]["label"]))
        with self.assertRaisesRegex(ValueError, REPORT):
            self.build()

    def test_row_evidence_matches_the_number_of_rows_and_inputs(self):
        valid = [["a" * 64], ["b" * 64], ["c" * 64]]
        with patch.dict(self.checks[0], proof=valid):
            self.build()
        for proof in (valid[:2], [[], *valid[1:]], [valid[0], ["?" * 64], valid[2]]):
            with self.subTest(proof=proof), patch.dict(self.checks[0], proof=proof):
                with self.assertRaisesRegex(ValueError, REPORT):
                    self.build()

    def test_open_example_still_needs_two_distinct_inputs_and_results(self):
        warmup = self.tasks["warmup"]["checks"][0]
        warmup.update(steps=[[], [rule("b")], [rule("c")]], input=["Возьми 1.", "Возьми 2."])
        self.assertTrue(self.build()[0]["parts"][0]["adapt"])
        for inputs in ([], ["Один"], ["Один", "Один"], ["Один", " "]):
            with self.subTest(inputs=inputs), patch.dict(warmup, input=inputs):
                with self.assertRaisesRegex(ValueError, "warmup"):
                    self.build()
        warmup["steps"][2] = []
        with self.assertRaisesRegex(ValueError, "warmup"):
            self.build()

    def test_coverage_binds_data_and_applicable_instructions(self):
        with self.assertRaisesRegex(ValueError, REPORT):
            self.build(self.coverage, init="changed")
        for name in self.files:
            with self.subTest(name=name), patch.dict(self.files, {name: "changed"}):
                with self.assertRaisesRegex(ValueError, "warmup" if name == "warmup.ts" else REPORT):
                    self.build(self.coverage)
        for obj, key in ((self.practice, "intro"), (self.practice["blockIntros"], "A"),
                         (self.report, "block"), (self.report, "text"), (self.lesson, "title"),
                         (self.topic, "edge"), (self.topic, "counter")):
            with self.subTest(key=key), patch.dict(obj, {key: "Другое условие."}):
                with self.assertRaisesRegex(ValueError, REPORT if obj is not self.topic else EXPERIENCE):
                    self.build(self.coverage)

    def test_coverage_detects_changed_result_or_missing_entry(self):
        with patch.dict(self.checks[0]["steps"][2][0], bags=["d" * 64]), self.assertRaisesRegex(ValueError, REPORT):
            self.build(self.coverage)
        del self.coverage[EXPERIENCE]
        with self.assertRaisesRegex(ValueError, EXPERIENCE):
            self.build(self.coverage)


if __name__ == "__main__":
    unittest.main()
