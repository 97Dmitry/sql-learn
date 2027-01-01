"""Проверки карты на малом каталоге с двумя модулями и упражнениями на общую тему."""
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch

skills = runpy.run_path(str(Path(__file__).with_name("skills.py")))
FIRST, SECOND, THIRD = "16.01.01", "16.01.02", "17.01.01"
ONE, TWO, THREE, FOUR = "16.01.01.01", "16.01.01.02", "17.01.01.01", "17.01.01.02"


def binding(requires, *tasks):
    return dict(description="Сравни цены двух товаров.", requires=requires, tasks=list(tasks),
                practice=tasks[0], control=tasks[1])


class SkillsTest(unittest.TestCase):
    def setUp(self):
        self.modules = []
        self.docs = {}
        self.warmup = "Отбери товары."
        self.bindings = {FIRST: binding([], ONE, TWO, "warmup"), SECOND: binding([FIRST], TWO, ONE),
                         THIRD: binding([SECOND, FIRST], THREE, FOUR, ONE)}
        for mid, chapters in (("16", [FIRST, SECOND]), ("17", [THIRD])):
            lid = mid + ".01"
            pid = lid + ".01"
            paths = [f"{lid}/lecture/{key[-2:]}-prices.md" for key in chapters]
            for path in paths:
                self.docs[path] = "# Сравнение цен\n\nТекст главы."
            paths.append(f"{lid}/topics.md")
            self.docs[paths[-1]] = ("## Предварительные знания\n\nСложение.\n\n## Темы урока\n\nЦены.\n\n"
                                    "## Что нужно уметь после урока\n\nСравнивать цены.\n\n[Краткий конспект](summary.md)")
            tasks = [dict(id=pid + n, block="A", text="Найди цену.") for n in (".01", ".02")]
            practice = dict(id=pid, intro="Покажи цены.", blockIntros={"A": "Учти скидки."}, tasks=tasks)
            lesson = dict(id=lid, title="Цены", chapters=paths, practices=[practice])
            goals = "### Перед началом\n\nСложение.\n\n### Темы уроков\n\nЦены.\n\n### Самопроверка\n\nНазови цену."
            self.modules.append(dict(id=mid, title="Покупки", lessons=[lesson], goals=goals))
        self.lesson = self.modules[0]["lessons"][0]
        self.practice = self.lesson["practices"][0]
        self.records, self.locked = self.build()

    def build(self, coverage=None):
        return skills["compile_skills"](self.modules, self.docs, self.bindings, self.warmup, coverage)

    def test_graph_in_course_order_with_full_chapter_paths_and_reused_tasks(self):
        self.assertEqual(self.build(self.locked)[0], self.records)
        self.assertEqual([s["id"] for s in self.records], [FIRST, SECOND, THIRD])
        self.assertEqual(self.records[0], dict(id=FIRST, lesson="16.01", chapter=self.lesson["chapters"][0],
                                               title="Сравнение цен", **self.bindings[FIRST]))
        self.assertEqual(self.records[2]["tasks"], [THREE, FOUR, ONE])
        self.assertEqual(self.records[2]["requires"], [SECOND, FIRST])

    def test_each_chapter_needs_exactly_one_skill(self):
        with patch.dict(self.bindings), self.assertRaisesRegex(ValueError, SECOND):
            del self.bindings[SECOND]
            self.build()
        with patch.dict(self.bindings, {"17.01.02": binding([FIRST], THREE, FOUR)}), self.assertRaisesRegex(
                ValueError, "17.01.02"):
            self.build()
        self.lesson["chapters"].append(self.lesson["chapters"][0])
        with self.assertRaisesRegex(ValueError, FIRST):
            self.build()

    def test_rejects_missing_material(self):
        for path in self.docs.copy():
            with self.subTest(path=path), patch.dict(self.docs), self.assertRaisesRegex(ValueError, path):
                del self.docs[path]
                self.build()

    def test_module_and_lesson_goals_are_required_even_without_lock(self):
        module = self.modules[0]
        with patch.dict(module, goals=module["goals"].replace("Цены.", "")), self.assertRaisesRegex(
                ValueError, "Темы уроков"):
            self.build()
        path = self.lesson["chapters"][-1]
        for goal in ("Сложение.", "Цены.", "Сравнивать цены."):
            with self.subTest(goal=goal), patch.dict(self.docs), self.assertRaisesRegex(ValueError, "16.01"):
                self.docs[path] = self.docs[path].replace(goal, "")
                self.build()

    def test_rejects_cycle_self_reference_orphan_and_duplicate_dependencies(self):
        for refs in ([THIRD], [SECOND], ["18.02.01"], [], [FIRST, FIRST]):
            with self.subTest(refs=refs), patch.dict(self.bindings[SECOND], requires=refs), self.assertRaisesRegex(
                    ValueError, SECOND):
                self.build()

    def test_warmup_and_all_local_tasks_are_required(self):
        with patch.dict(self.bindings[FIRST], tasks=[ONE, TWO]), self.assertRaisesRegex(ValueError, "разминка"):
            self.build()
        key = "16.01.01.03"
        self.practice["tasks"].append(dict(id=key, text="Покажи скидки.", block="A"))
        self.bindings[THIRD]["tasks"].append(key)
        with self.assertRaisesRegex(ValueError, key):
            self.build()

    def test_rejects_repeated_task_in_catalog(self):
        self.practice["tasks"].append(self.practice["tasks"][0])
        with self.assertRaisesRegex(ValueError, ONE):
            self.build()

    def test_rejects_missing_description_unknown_assignment_and_invalid_pairs(self):
        for changes in (dict(description=" "), dict(tasks=[ONE, TWO, "17.01.01.09"]), dict(tasks=[ONE, TWO, ONE]),
                        dict(practice=TWO), dict(control=THREE), dict(practice=None), dict(tasks=[])):
            with self.subTest(changes=changes), patch.dict(self.bindings[FIRST], changes), self.assertRaisesRegex(
                    ValueError, FIRST):
                self.build()

    def test_removing_even_a_redundant_link_or_replacing_exercise_requires_review(self):
        for changes in (dict(requires=[SECOND]), dict(tasks=[THREE, FOUR]), dict(practice=ONE)):
            with self.subTest(changes=changes), patch.dict(self.bindings[THIRD], changes), self.assertRaisesRegex(
                    ValueError, "17.01"):
                self.build(self.locked)

    def test_lock_tracks_material_goals_and_conditions(self):
        for source, field in ((self.modules[0], "goals"), (self.lesson, "title"), (self.practice, "intro"),
                              (self.practice["blockIntros"], "A"), (self.practice["tasks"][0], "text"),
                              (self.docs, self.lesson["chapters"][0]), (self.docs, self.lesson["chapters"][-1])):
            with self.subTest(field=field), patch.dict(source), self.assertRaisesRegex(ValueError, "16.01"):
                source[field] += " Уточнение."
                self.build(self.locked)
        self.warmup += " Уточнение."
        with self.assertRaisesRegex(ValueError, "warmup"):
            self.build(self.locked)

    def test_lock_detects_removed_module_even_if_its_skills_are_also_removed(self):
        self.modules.pop()
        del self.bindings[THIRD]
        with self.assertRaisesRegex(ValueError, "17.01"):
            self.build(self.locked)

    def test_rejects_duplicate_keys_in_source_file(self):
        with patch.object(Path, "read_text", return_value='{"16.01": {}, "16.01": {}}'):
            with self.assertRaisesRegex(ValueError, "16.01"):
                skills["load"]("map.json")


if __name__ == "__main__":
    unittest.main()
