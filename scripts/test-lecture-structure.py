"""Проверки на малых примерах. Настоящие файлы курса не меняются."""
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
import unittest

check_lecture = runpy.run_path(str(Path(__file__).with_name("check-lecture-structure.py")))["check_lecture"]
REFERENCE = "[Список выражений](https://www.postgresql.org/docs/18/queries-select-lists.html#QUERIES-SELECT-LISTS)"


class StructureTest(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.lecture = Path(directory.name)
        self.write("README.md", "# Урок о выборке\n[Чтение](01-select.md)")
        self.write("00-orientation.md", "# Первый запрос\nТекст.\n[Темы](../topics.md)")
        self.write("01-select.md", "# Столбцы\n## `SELECT`\n```sql\nSELECT 1;\n```")
        self.write("90-self-check.md", "# Самопроверка\nЧто изменится?")
        self.write("91-further-reading.md", "# Чтение\n## Источники\n" + REFERENCE)

    def write(self, name, text):
        (self.lecture / name).write_text(text, encoding="utf-8")

    def test_different_layouts(self):
        self.assertEqual(check_lecture(self.lecture), [])
        self.write("02-names.md", "# Имена\n## Кавычки\n### Идентификаторы\nОписание.")
        self.assertEqual(check_lecture(self.lecture), [])

    def test_real_link_in_sources(self):
        for text in (REFERENCE + "\n## Источники\nСм. выше.", f"## Источники\n```\n{REFERENCE}\n```",
                     f"## Источники\nПример: `{REFERENCE}`", f"## Источники\n!{REFERENCE}",
                     f"## Источники\n<!-- {REFERENCE} -->\nНет.", "## Источники\n" + REFERENCE.replace("18", "17"),
                     f"## Источники\n{REFERENCE}\n## Источники\n{REFERENCE}"):
            with self.subTest(text=text):
                self.write("91-further-reading.md", "# Чтение\n" + text)
                self.assertIn("документацию PostgreSQL 18", " ".join(check_lecture(self.lecture)))
        self.write("91-further-reading.md", "# Чтение\n## Источники\n" + REFERENCE.replace("Список выражений", "`SELECT`"))
        self.assertEqual(check_lecture(self.lecture), [])

    def test_headings_and_examples(self):
        for text, message in (("## Правила\nТекст.", "первого уровня"), ("# Тема\n# Другая\nТекст.", "первого уровня"),
                              ("# Тема\n## Бумага\n## Пергамент\nТекст.", "пустой раздел"),
                              ("# Тема\n## Definitions\nТекст.", "русском"),
                              ("# Тема\n```sql\nSELECT 1;", "не закрыт"), ("# Тема\n```\n```", "нет примеров")):
            with self.subTest(text=text):
                self.write("01-select.md", text)
                self.assertIn(message, " ".join(check_lecture(self.lecture)))

    def test_required_reading(self):
        (self.lecture / "README.md").unlink()
        self.write("00-orientation.md", "# Выборка\nПример: `[Темы](../topics.md)`")
        self.write("90-self-check.md", "# Вопросы\n`?` [Ссылка](https://example.org/?a=1)\n```\n?\n```")
        issues = " ".join(check_lecture(self.lecture))
        for message in ("нет обязательного файла", "нет ссылки на карту", "нет вопросов"):
            self.assertIn(message, issues)


if __name__ == "__main__":
    unittest.main()
