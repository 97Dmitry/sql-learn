"""Проверки изоляции и условий повышения L4. Docker и сервер здесь не вызываются."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import subprocess
import unittest
from unittest.mock import Mock, patch

from infrastructure import replication, upgrade
from infrastructure.docker import (Container, Docker, LABEL, SOCKET, UPSTREAM, VOLUMES,
                                   check_isolation, image_id)


MAIN = runpy.run_path(str(Path(__file__).with_name("check-infrastructure.py")))["main"]
ID = "1" * 64
IMAGE = "sha256:" + "2" * 64
VOLUME = "3" * 64
SOURCE = "4" * 64


def container(docker):
    return {
        "Id": ID, "Image": IMAGE, "Name": "/sql-learn-l4-" + docker.token + "-test",
        "Config": {"User": "postgres", "Labels": {LABEL: docker.token}},
        "HostConfig": {
            "NetworkMode": "none", "Privileged": False, "ReadonlyRootfs": True,
            "PidsLimit": 128, "IpcMode": "private",
            "CapDrop": ["ALL"], "SecurityOpt": ["no-new-privileges"],
            "RestartPolicy": {"Name": "no"}, "Tmpfs": {"/tmp": "", VOLUMES[18]: ""},
        },
        "Mounts": [{"Destination": SOCKET, "Name": VOLUME, "Type": "volume",
                    "Driver": "local", "RW": True}],
    }


class InfrastructureTests(unittest.TestCase):
    def setUp(self):
        with patch("infrastructure.docker.docker_environment", return_value={}):
            self.docker = Docker([])
        self.docker.images = {18: IMAGE}
        self.info = container(self.docker)

    def test_only_explicit_run_opens_docker(self):
        with patch.dict(MAIN.__globals__, Docker=Mock(side_effect=AssertionError)), \
             contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            for args in ([], ["--r", "all"], ["--run", "prod"], ["--static", "--run", "switch"],
                         ["--run", "upgrade", "--host", "db"]):
                with patch("sys.argv", ["test", *args]), self.assertRaises(SystemExit) as error:
                    MAIN()
                self.assertEqual(error.exception.code, 2)
            with patch("sys.argv", ["test", "--static"]):
                MAIN()
            with patch("sys.argv", ["test", "--run", "all"]), \
                 patch.object(Path, "read_text", return_value='{"init":"changed"}'), \
                 self.assertRaisesRegex(RuntimeError, "SQL инициализации"):
                MAIN()

    def test_image_and_volume_layout(self):
        info = {"Id": IMAGE, "Os": "linux", "RepoDigests": ["postgres@" + IMAGE],
                "Config": {"Env": ["PG_MAJOR=18"], "Volumes": {VOLUMES[18]: {}}}}
        self.assertEqual(image_id(info, 18), IMAGE)
        for change in ({"RepoDigests": ["other/postgres@" + IMAGE]}, {"RepoDigests": []},
                       {"Os": "windows"}, {"Id": "postgres:18"},
                       {"Config": dict(info["Config"], Env=["PG_MAJOR=17"])},
                       {"Config": dict(info["Config"], Volumes={"/extra": {}})}):
            with self.assertRaises(RuntimeError):
                image_id({**info, **change}, 18)

    def test_no_host_access_or_restart(self):
        for change in ({"Privileged": True}, {"NetworkMode": "bridge"}, {"ReadonlyRootfs": False},
                       {"CapAdd": ["SYS_ADMIN"]}, {"SecurityOpt": []}, {"Binds": ["/:/host"]},
                       {"IpcMode": "host"}, {"PidMode": "host"}, {"PidsLimit": -1},
                       {"VolumesFrom": ["foreign"]}, {"PublishAllPorts": True},
                       {"RestartPolicy": {"Name": "always"}}, {"Tmpfs": {"/tmp": ""}},
                       {"PortBindings": {"5432/tcp": []}}):
            info = container(self.docker)
            info["HostConfig"].update(change)
            with self.subTest(change=change), self.assertRaises(RuntimeError):
                check_isolation(info, IMAGE, 18, None)

    def test_only_read_only_socket_from_own_source(self):
        sockets = self.info["Mounts"]
        sockets.append(dict(sockets[0], Destination=UPSTREAM, Name=SOURCE, RW=False))
        self.assertEqual(check_isolation(self.info, IMAGE, 18, SOURCE), VOLUME)
        for change in ({"RW": True}, {"Type": "bind"}, {"Name": VOLUME}, {"Name": "foreign"}):
            info = dict(self.info, Mounts=[sockets[0], {**sockets[1], **change}])
            with self.assertRaises(RuntimeError):
                check_isolation(info, IMAGE, 18, SOURCE)
        with self.assertRaises(RuntimeError):
            check_isolation(self.info, IMAGE, 18, None)

    def transactions(self, final):
        self.docker.call = Mock(side_effect=[
            ID.encode(), json.dumps([self.info]), b"", json.dumps([final]), b""])
        with self.docker.node("test") as node:
            self.assertEqual(node.socket, VOLUME)
            raise ValueError("искусственный отказ")

    def test_cleanup_even_after_scenario_failure(self):
        with self.assertRaisesRegex(ValueError, "искусственный отказ"):
            self.transactions(self.info)
        calls = self.docker.call.call_args_list
        self.assertEqual([c.args[0] for c in calls], ["create", "inspect", "start", "inspect", "rm"])
        self.assertEqual(calls[-1].args, ("rm", "--force", "--volumes", ID))

    def test_cleanup_refuses_mismatched_identity(self):
        for change in ({"Name": "/sql-learn-postgres"}, {"Id": ID[:12]}, {"Config": {"Labels": {}}},
                       {"Config": {"Labels": {LABEL: "other"}}}):
            with self.assertRaisesRegex(RuntimeError, "метка"):
                self.transactions({**self.info, **change})
            self.assertNotIn("rm", [c.args[0] for c in self.docker.call.call_args_list])

    def test_interrupted_create_recovers_only_own_full_id(self):
        for error in (KeyboardInterrupt(), subprocess.TimeoutExpired("docker", 60)):
            self.docker.call = Mock(side_effect=[error, ID.encode(), json.dumps([self.info]), b""])
            with self.subTest(error=error), self.assertRaises(type(error)), self.docker.node("test"):
                self.fail("Прерванный create не должен запустить узел")
            calls = self.docker.call.call_args_list
            self.assertEqual([c.args[0] for c in calls], ["create", "ps", "inspect", "rm"])
            self.assertIn(f"label={LABEL}={self.docker.token}", calls[1].args)
            self.assertIn(f"name=^{self.info['Name']}$", calls[1].args)
            self.assertEqual(calls[-1].args, ("rm", "--force", "--volumes", ID))

    def test_uncertain_create_never_removes_a_foreign_node(self):
        foreign = dict(self.info, Config={"Labels": {LABEL: "other"}})
        for replies in ([b""], [ID[:12].encode()], [f"{ID}\n{SOURCE}".encode()],
                        [ID.encode(), json.dumps([foreign])]):
            self.docker.call = Mock(side_effect=[RuntimeError("create"), *replies])
            with self.assertRaises(RuntimeError), self.docker.node("test"):
                self.fail("Неожиданный запуск")
            self.assertTrue(all(c.args[0] in ("create", "ps", "inspect")
                                for c in self.docker.call.call_args_list))

    def test_fence_requires_completed_stop(self):
        old = Container(self.docker, ID, self.info["Name"][1:], 18, VOLUME)
        stopped = {"Status": "exited", "Running": False, "Restarting": False}
        for change in ({"Status": "paused"}, {"Running": True}, {"Restarting": True}):
            self.docker.call = Mock(return_value=json.dumps([dict(self.info, State=stopped | change)]))
            with self.assertRaisesRegex(RuntimeError, "не остановлен"):
                old.assert_stopped()

    def test_sequence_names_are_checked_before_interpolation(self):
        node = Mock(spec=Container)
        names = [f"academy.item_{n}_seq" for n in range(16)] + ["sandbox.outbox15_id_seq"]
        for name in ("public.unexpected", "academy.foo;select 1", "academy.foo\nbar", names[1]):
            node.command.reset_mock()
            node.command.return_value = "\n".join([name] + names[1:]).encode()
            with self.assertRaisesRegex(RuntimeError, "состав последовательностей"):
                upgrade.sequence_state(node)
            node.command.assert_called_once()

    def test_no_promotion_without_proof(self):
        old = Mock(spec=Container, docker=self.docker)
        candidate = Mock(spec=Container, docker=self.docker)
        candidate.name = "standby"
        origin = ("0123", 1)
        for status in (b"f", b"", b"NULL"):
            candidate.command.side_effect = [b"0123", b"t|not paused|1", status]
            with self.assertRaises(replication.Behind):
                replication.promote(old, candidate, origin, "0/1111")
        for replies in ([b"other"], [b"0124"], [b"0123", b"t|not paused|2"], [b"0123", b"t|paused|1"],
                        [b"0123", b"t|pause requested|1"], [b"0123", b"f|not paused|1"]):
            candidate.command.side_effect = replies
            with self.assertRaises(RuntimeError):
                replication.promote(old, candidate, origin, "0/1111")
        self.assertTrue(all(c.args[0] == "psql" for c in candidate.command.call_args_list))
        candidate.command.reset_mock()
        old.assert_stopped.side_effect = RuntimeError("ведущий работает")
        with self.assertRaisesRegex(RuntimeError, "ведущий работает"):
            replication.promote(old, candidate, origin, "0/1111")
        candidate.command.assert_not_called()


if __name__ == "__main__":
    unittest.main()
