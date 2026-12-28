"""Exercise the release decision without a GitHub token, Git history or Docker."""
import json
from pathlib import Path
import runpy
import tempfile
import unittest


policy = runpy.run_path(str(Path(__file__).with_name("release-version.py")))
release_required = policy["release_required"]
package_version = policy["package_version"]


class ReleaseVersionTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)

    def test_unchanged_version_needs_no_release_notes(self):
        self.assertFalse(release_required(self.root, "1.1.0", "1.1.0"))

    def test_numeric_increase_requires_nonempty_notes_for_that_version(self):
        notes = self.root / "docs/releases/v1.10.0.md"
        notes.parent.mkdir(parents=True)
        with self.assertRaises(ValueError):
            release_required(self.root, "1.9.9", "1.10.0")
        notes.write_text(" \n")
        with self.assertRaises(ValueError):
            release_required(self.root, "1.9.9", "1.10.0")
        notes.write_text("Release notes")
        self.assertTrue(release_required(self.root, "1.9.9", "1.10.0"))
        with self.assertRaises(ValueError):
            release_required(self.root, "2.0.0", "1.10.0")

    def test_invalid_version_cannot_pass_even_if_unchanged(self):
        for value in ("1.0", "v1.2.3", "1.2.03", "1.0.0-rc1", "65536.0.1", "1.2.3\n", None):
            with self.subTest(version=value), self.assertRaises(ValueError):
                release_required(self.root, value, value)

    def test_both_lockfile_entries_must_match(self):
        folder = self.root / "trainer"
        folder.mkdir()
        (folder / "package.json").write_text('{"version":"1.2.3"}')
        for top, package in [("1.2.3", "1.2.3"), ("1.0.0", "1.2.3"), ("1.2.3", "1.0.0")]:
            (folder / "package-lock.json").write_text(json.dumps({
                "version": top, "packages": {"": {"version": package}},
            }))
            if top == package:
                self.assertEqual(package_version(self.root), top)
            else:
                with self.assertRaises(ValueError):
                    package_version(self.root)


if __name__ == "__main__":
    unittest.main()
