"""Проверки каталога проектов и контрольных задач без доступа к базе."""

import re
import runpy
import unittest
from collections import Counter
from decimal import Decimal
from pathlib import Path
from statistics import median


ROOT = Path(__file__).resolve().parents[1]
projects = runpy.run_path(str(ROOT / "scripts/projects.py"))
builder = runpy.run_path(str(ROOT / "scripts/build-trainer-course.py"))
compile_projects = projects["compile_projects"]
parse = projects["parse"]


def catalog():
    """Связи реальных глав и задач без готовой сборки и без профиля."""
    modules, docs, skills = [], {}, []
    bindings = runpy.run_path(str(ROOT / "scripts/skills.py"))["load"]("map.json")
    for folder in sorted((ROOT / "course").glob("module-[0-9][0-9]")):
        mid = folder.name[-2:]
        module = dict(id=mid, lessons=[])
        modules.append(module)
        for directory in sorted(folder.glob("lesson-[0-9][0-9]-*")):
            lid = mid + "." + directory.name[7:9]
            practices = [builder["practice"](p, lid) for p in (directory / "practices").glob("practice-*.md")]
            lesson = dict(id=lid, chapters=[], practices=practices)
            module["lessons"].append(lesson)
            for chapter in sorted((directory / "lecture").glob("[0-8][0-9]-*.md")):
                if chapter.name.startswith("00-"):
                    continue
                page = builder["key"](chapter)
                docs[page] = builder["read"](chapter)
                lesson["chapters"].append(page)
                key = lid + "." + chapter.name[:2]
                skills.append(dict(id=key, lesson=lid, chapter=page, **bindings[key]))
    for key in ["course/labs/README.md", *projects["LABS"].values()]:
        docs[key] = builder["read"](ROOT / key)
    return modules, docs, skills


class ProjectsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.modules, cls.docs, cls.skills = catalog()
        cls.texts = projects["sources"]()
        cls.records = compile_projects(cls.modules, cls.docs, cls.skills, cls.texts)

    def test_all_skills_have_materials_practice_and_required_labs(self):
        bindings = {s["id"]: s for s in self.skills}
        stages = [step for project in self.records for step in project["stages"]]
        self.assertEqual({key for step in stages for key in step["skills"]}, set(bindings))
        for project in self.records:
            for step in project["stages"]:
                related = [bindings[key] for key in step["skills"]]
                self.assertEqual(set(step["materials"]), {s["chapter"] for s in related})
                self.assertEqual(set(step["exercises"]), {s["practice"] for s in related})
                self.assertEqual(bool(step["labs"]), project["environment"] != "local")
                self.assertTrue(all(path in self.docs for path in step["labs"]))
            self.assertNotRegex(self.texts[project["id"]], r"(?i)```sql|/submissions/|/reviews/")
        for field in ("title", "task", "check"):
            self.assertEqual(len({s[field] for s in stages}), len(stages), field)

    def test_new_skill_or_module_needs_explicit_coverage(self):
        extra = dict(self.skills[0], id="01.01.98")
        with self.assertRaisesRegex(ValueError, "01.01.98"):
            compile_projects(self.modules, self.docs, self.skills + [extra], self.texts)
        with self.assertRaisesRegex(ValueError, "16"):
            compile_projects(self.modules + [dict(id="16", lessons=[])], self.docs, self.skills, self.texts)
        with self.assertRaisesRegex(ValueError, "Повтор"):
            compile_projects(self.modules, self.docs, self.skills * 2, self.texts)

    def test_missing_or_unrecognized_project(self):
        for key in self.texts:
            with self.subTest(key=key), self.assertRaises(ValueError):
                changed = dict(self.texts)
                del changed[key]
                compile_projects(self.modules, self.docs, self.skills, changed)
        with self.assertRaises(ValueError):
            compile_projects(self.modules, self.docs, self.skills, dict(self.texts, extra=""))

    def test_removed_stage_metric_or_check_in_every_project(self):
        for pid, text in self.texts.items():
            for section in projects["SECTIONS"]:
                with self.subTest(pid=pid, section=section), self.assertRaises(ValueError):
                    parse(pid, text.replace("## " + section + "\n", "", 1))
            for match in re.finditer(r"^### .+?\n<!-- .+? -->.*?(?=^##|\Z)", text, re.M | re.S):
                with self.subTest(pid=pid, index=match.start()), self.assertRaises(ValueError):
                    parse(pid, text[:match.start()] + text[match.end():])
            for match in re.finditer(r"^\*\*.+?\.\*\* .+$", text, re.M):
                with self.subTest(pid=pid, index=match.start()), self.assertRaises(ValueError):
                    parse(pid, text[:match.start()] + text[match.end():])

    def test_invalid_or_empty_input(self):
        sales = self.texts["sales"]
        for before, after in (("2 заказа\n", "3 заказа\n"), ("<!-- lines ", "<!-- lines 01.01.01 "),
                              ("<!-- labels ", "<!-- lines "), ("**Опыт.**", "**Контроль.**")):
            with self.subTest(before=before), self.assertRaises(ValueError):
                parse("sales", sales.replace(before, after, 1))
        empty = re.sub(r"^\*\*Опыт\.\*\* .*?$", "**Опыт.** ", sales, count=1, flags=re.M)
        with self.assertRaises(ValueError):
            parse("sales", empty)

    def test_missing_skill_reference_or_changed_exercise(self):
        for replacement in ("", "99.99.99 "):
            sales = self.texts["sales"].replace("01.01.01 ", replacement, 1)
            with self.subTest(replacement=replacement), self.assertRaises(ValueError):
                compile_projects(self.modules, self.docs, self.skills, dict(self.texts, sales=sales))
        for field in ("lesson", "chapter", "practice"):
            changed = [dict(self.skills[0], **{field: "missing"}), *self.skills[1:]]
            with self.subTest(field=field), self.assertRaises(ValueError):
                compile_projects(self.modules, self.docs, changed, self.texts)
        for page in [self.skills[0]["chapter"], "course/labs/README.md", *projects["LABS"].values()]:
            with self.subTest(page=page), self.assertRaises(ValueError):
                compile_projects(self.modules, {**self.docs, page: ""}, self.skills, self.texts)

    def test_independent_calculations_for_all_metrics(self):
        # Малые контрольные случаи из условий. Это проверка самих примеров,
        # не замена измерений и наблюдений ученика на сервере.
        ids = Counter([1, 1, 3])
        actual = len([i for i in [1, 2, 3] if ids[i] != 1])
        diff = Decimal("16.50") - (Decimal("20.00") - Decimal("3.00"))
        cents = sum(map(abs, [Decimal("0.01"), Decimal("-0.01")]))
        cohort = set("АБВГ")
        rate = len(set("АА") & cohort) * 100 / len(cohort)
        a, b = Counter("ААБ"), Counter("АББ")
        pairs = {(event, consumer) for event in [7, 8] for consumer in ["wallet", "mail"]}
        missing = pairs - {(7, "wallet"), (8, "wallet"), (7, "mail")}
        expected = {
            "sales": dict(orders=f"{len(set([1, 1, 2]))} заказа", units=f"{2+2} штуки",
                          revenue=f"{3*10-2:.2f} USD"),
            "finance": dict(orders=f"{actual} заказа", currencies=f"{diff:.2f} EUR".replace("-", "−"),
                            compensation=f"{cents:.2f} USD"),
            "retention": dict(cohort=f"{len(set('ААБ'))} покупателя", rate=f"{rate:.2f} %".replace(".", ",")),
            "booking": dict(occupied=f"{sum(dict([('А', 2), ('А', 2)]).values())} места",
                            excess=f"{max(max(0, n-2) for n in (2, 3, 1))} место",
                            duplicates=f"{len(set([7, 7, 8]))-1} бронь"),
            "slow-report": dict(time=f"{median([10, 7, 11, 35, 8])} мс", rows=f"{(7-4)*3} строк",
                                blocks="14 блоков"),
            "locks": dict(duration=f"{170-130} мс", blocked=f"{len({p for p, _ in [(31, 20), (31, 21)]})} сеанс"),
            "scale": dict(read=f"{median([6, 8, 11, 12, 63])} мс", write=f"{median([7+3]*5)} мс",
                          indexes=f"{24576-8192} байта", results=f"{sum((a-b).values())+sum((b-a).values())} строки"),
            "coupons": dict(missing=f"{len(missing)} пара", repeats=f"{[100, 100, 100, 120].count(100)-1} повтора",
                            applied=f"{len(set([7, 7]))} применение"),
        }
        got = {p["id"]: {m["id"]: m["sample"]["expected"] for m in p["metrics"]} for p in self.records}
        self.assertEqual(got, expected)
        for project in self.records:
            for metric in project["metrics"]:
                sample = metric["sample"]
                self.assertTrue(sample["input"].strip())
                self.assertNotEqual(sample["incorrect"], expected[project["id"]][metric["id"]])


if __name__ == "__main__":
    unittest.main()
