"""Проверки источников, стенда и протокола наблюдения без подключения к серверу."""
import asyncio
import hashlib
import json
import os
from pathlib import Path
import runpy
import subprocess
import unittest
from unittest.mock import patch

from labs import ROOT, reviewed_blocks
from labs.concurrency import waiting
from labs.session import CONTAINER, docker_environment, verify_container


ENTRY = runpy.run_path(str(Path(__file__).with_name("check-lecture-labs.py")))
SOURCE = "module-08/lesson-01-insert/lecture/01-scope.md:2"
SOCKET = "unix:///var/run/docker.sock"


def sample_info():
    return {
        "Id": "a" * 64, "Name": "/" + CONTAINER,
        "Config": {"Image": "postgres:18", "Labels": {
            "com.docker.compose.project": "sql-learn-verify",
            "com.docker.compose.service": "postgres",
            "com.docker.compose.project.config_files": str(ROOT / "infra/verify.compose.yml"),
        }},
        "State": {"Health": {"Status": "healthy"}},
        "HostConfig": {"NetworkMode": "none", "Tmpfs": {"/var/lib/postgresql": ""}},
        "Mounts": [{"Type": "bind", "RW": False, "Source": str(ROOT / "db/init"),
                    "Destination": "/docker-entrypoint-initdb.d"}],
    }


class LabInputs(unittest.TestCase):
    def sources(self, sql, manifest):
        chapter = f"```sql\nSELECT 0;\n```\n```sql\n{sql}\n```\n"
        return patch.object(Path, "read_text", side_effect=[manifest, chapter])

    def test_selects_one_reviewed_block(self):
        digest = hashlib.sha256(b"SELECT 1;").hexdigest()
        line = f"{digest} test {SOURCE}"
        with self.sources("SELECT 1;", line):
            self.assertEqual(reviewed_blocks(), {"test": "SELECT 1;"})
        for other in (line.replace("test", "other"), line.replace(":2", ":1")):
            with self.sources("SELECT 1;", line + "\n" + other), self.assertRaises(RuntimeError):
                reviewed_blocks()

    def test_fails_before_docker(self):
        with patch.object(subprocess, "check_output") as docker:
            for sql in ("", "SELECT 2;", "\\i other.sql"):
                digest = hashlib.sha256((sql if sql != "SELECT 2;" else "SELECT 1;").encode()).hexdigest()
                for sandbox in (False, True):
                    with self.subTest(sql=sql, sandbox=sandbox), self.sources(sql, f"{digest} test {SOURCE}"):
                        with self.assertRaises(RuntimeError):
                            asyncio.run(ENTRY["main"](sandbox=sandbox))
            docker.assert_not_called()

    def test_never_opens_unapproved_paths(self):
        for path in ("../other.sql", "course/progress.md:1", SOURCE.replace("/lecture/", "/submissions/")):
            with patch.object(Path, "read_text", return_value=f"bad test {path}") as read:
                with self.assertRaises(RuntimeError):
                    reviewed_blocks()
                read.assert_called_once()


class WaitEvidence(unittest.TestCase):
    def test_previous_wait_prevents_start(self):
        async def observer(probe):
            raise RuntimeError("Исходная выдача непуста")

        async def run():
            async with waiting(observer, "probe", None, None, "statement"):
                self.fail("Нельзя продолжать при незавершённом предыдущем ожидании")

        with self.assertRaisesRegex(RuntimeError, "Исходная выдача"):
            asyncio.run(run())

    def test_wrong_direction_then_completion_is_not_evidence(self):
        async def waiter(sql):
            return "00000", []

        async def holder(sql):
            self.fail("Команда отправлена блокирующему сеансу")

        waiter.pid, waiter.name = 10, "B"
        holder.pid, holder.name = 20, "A"

        async def observer(probe, rows=""):
            return "00000", [] if rows == "" else ["20|10"]

        async def run():
            async with waiting(observer, "probe", waiter, holder, "statement"):
                self.fail("Ожидалось 10 → 20, получено 20 → 10")

        with self.assertRaisesRegex(RuntimeError, "до наблюдения блокировки"):
            asyncio.run(run())


class LabTarget(unittest.TestCase):
    def test_other_container_or_remote_endpoint(self):
        for env in ({"COURSE_CONTAINER": "sql-learn-postgres"}, {"DOCKER_HOST": "tcp://remote:2375"}):
            with patch.dict(os.environ, env, clear=True), patch.object(subprocess, "check_output") as docker:
                with self.assertRaises(RuntimeError):
                    verify_container()
                docker.assert_not_called()
        with patch.dict(os.environ, {"DOCKER_CONTEXT": "other", "DOCKER_HOST": SOCKET}, clear=True):
            with patch.object(subprocess, "check_output", return_value="ssh://remote"), self.assertRaises(RuntimeError):
                docker_environment()

    def inspect(self, info):
        with patch.dict(os.environ, {"DOCKER_HOST": SOCKET}, clear=True):
            with patch.object(subprocess, "check_output", return_value=json.dumps([info])):
                return verify_container()

    def test_pins_container_id_and_socket(self):
        info = sample_info()
        container, env = self.inspect(info)
        self.assertEqual(container, info["Id"])
        self.assertEqual(env["DOCKER_HOST"], SOCKET)

    def test_requires_isolated_healthy_disposable_instance(self):
        for field, value in (
            ("Id", "abc123"), ("Name", "/sql-learn-postgres"), ("Config.Image", "postgres:latest"),
            ("State.Health.Status", "starting"), ("HostConfig.NetworkMode", "bridge"),
            ("HostConfig.Tmpfs", {}), ("Mounts.0.RW", True), ("Mounts.0.Source", "/other/init"),
            ("Mounts.0.Type", "volume"), ("Mounts.0.Destination", "/other"),
        ):
            with self.subTest(field=field):
                info = sample_info()
                parent = info
                *steps, name = field.split(".")
                for step in steps:
                    parent = parent[int(step) if step.isdigit() else step]
                parent[name] = value
                with self.assertRaises(RuntimeError):
                    self.inspect(info)
        for key in sample_info()["Config"]["Labels"]:
            info = sample_info()
            del info["Config"]["Labels"][key]
            with self.assertRaises(RuntimeError):
                self.inspect(info)
        info = sample_info()
        info["Mounts"].append({"Type": "volume"})
        with self.assertRaises(RuntimeError):
            self.inspect(info)


if __name__ == "__main__":
    unittest.main()
