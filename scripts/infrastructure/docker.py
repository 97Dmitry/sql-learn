"""Локальный Docker. Разрешены только собственные новые контейнеры, без сети и каталогов хоста."""
import json
import re
import secrets
import subprocess
from contextlib import contextmanager
from dataclasses import dataclass

from labs import require
from labs.session import docker_environment


LABEL = "org.sql-learn.infrastructure"
SOCKET = "/run/postgresql"
UPSTREAM = "/source"
VOLUMES = {17: "/var/lib/postgresql/data", 18: "/var/lib/postgresql"}


def image_id(info, major):
    """Разрешить тег один раз: последующая смена тега не подменит соседний узел."""
    repo = r"(?:(?:index\.)?docker\.io/library/)?postgres@sha256:[0-9a-f]{64}"
    require(major in VOLUMES and info["Os"] == "linux"
            and re.fullmatch(r"sha256:[0-9a-f]{64}", info["Id"])
            and any(re.fullmatch(repo, d) for d in info.get("RepoDigests") or [])
            and f"PG_MAJOR={major}" in (info["Config"].get("Env") or [])
            and set(info["Config"].get("Volumes") or {}) == {VOLUMES[major]},
            f"Ожидается официальный Linux-образ postgres:{major}")
    return info["Id"]


def check_owner(info, container_id, name, token):
    require(re.fullmatch("[0-9a-f]{64}", container_id) and info["Id"] == container_id
            and info["Name"] == "/" + name and (info["Config"].get("Labels") or {}).get(LABEL) == token,
            "ID, имя или метка одноразового узла не совпадают")


def check_isolation(info, image, major, upstream):
    config, host = info["Config"], info["HostConfig"]
    require(info["Image"] == image and config["User"] == "postgres"
            and host["NetworkMode"] == "none" and not host["Privileged"]
            and host["ReadonlyRootfs"] and host["CapDrop"] == ["ALL"]
            and not host.get("CapAdd") and not host.get("Devices") and host.get("PidsLimit") == 128
            and not host.get("PidMode") and host.get("IpcMode") == "private"
            and any(option in ("no-new-privileges", "no-new-privileges=true")
                    for option in host.get("SecurityOpt") or [])
            and not host.get("PortBindings") and not host.get("PublishAllPorts")
            and not host.get("Binds") and not host.get("VolumesFrom")
            and host["RestartPolicy"]["Name"] in ("no", "")
            and set(host.get("Tmpfs") or {}) == {"/tmp", VOLUMES[major]},
            "Небезопасные параметры запуска узла")
    mounts = {m["Destination"]: m for m in info["Mounts"]}
    allowed = {SOCKET, UPSTREAM} if upstream else {SOCKET}
    require(set(mounts) == allowed and len(info["Mounts"]) == len(allowed)
            and all(m["Type"] == "volume" and m["Driver"] == "local" for m in mounts.values())
            and mounts[SOCKET]["RW"] and re.fullmatch("[0-9a-f]{64}", mounts[SOCKET]["Name"])
            and (not upstream or (not mounts[UPSTREAM]["RW"] and mounts[UPSTREAM]["Name"] == upstream
                                 and mounts[SOCKET]["Name"] != upstream)),
            "Ожидаются только временные тома Unix-сокетов")
    return mounts[SOCKET]["Name"]


@dataclass
class Container:
    docker: "Docker"
    id: str
    name: str
    major: int
    socket: str

    def command(self, *args, data=b"", error=None):
        """Никаких подключений к хосту. Ожидаемую ошибку проверяем и по коду, и по причине."""
        return self.docker.call("exec", "-i", self.id, *args, data=data, error=error)

    def fence(self):
        self.docker.inspect(self.id, self.name)
        self.docker.call("stop", "--time=3", self.id)
        self.assert_stopped()

    def assert_stopped(self):
        state = self.docker.inspect(self.id, self.name)["State"]
        require(state["Status"] == "exited" and not state["Running"] and not state["Restarting"],
                "Нельзя передать запись: прежний узел не остановлен")


class Docker:
    def __init__(self, majors):
        self.env = docker_environment()
        self.token = secrets.token_hex(12)
        self.images = {}
        if majors:
            print(f"Запуск {LABEL}={self.token}")
        for major in majors:
            info, = json.loads(self.call("image", "inspect", f"postgres:{major}"))
            self.images[major] = image_id(info, major)
            print(f"postgres:{major} {self.images[major]}")

    def call(self, *args, data=b"", error=None):
        result = subprocess.run(["docker", *args], input=data, capture_output=True,
                                env=self.env, timeout=60)
        diagnostic = result.stderr.decode(errors="replace")
        if error:
            require(result.returncode != 0 and re.search(error, diagnostic),
                    f"Не подтверждён ожидаемый отказ {error}: {diagnostic[-800:]}")
        elif result.returncode:
            raise RuntimeError(f"docker {args[0]}: {diagnostic[-1000:]}")
        return result.stdout

    def inspect(self, cid, name):
        info, = json.loads(self.call("inspect", "--type=container", cid))
        check_owner(info, cid, name, self.token)
        return info

    def remove(self, cid, name):
        if not cid:
            # При тайм-ауте или прерывании create движок мог создать контейнер,
            # а клиент — не получить его ID. По имени ничего не удаляем.
            cid = self.call("ps", "--all", "--quiet", "--no-trunc",
                            "--filter", f"label={LABEL}={self.token}",
                            "--filter", f"name=^/{name}$").decode().strip()
            if not cid:
                return
        require(re.fullmatch("[0-9a-f]{64}", cid), "Не удалось однозначно определить ID узла")
        self.inspect(cid, name)
        self.call("rm", "--force", "--volumes", cid)

    @contextmanager
    def node(self, role, major=18, source=None):
        """Дочерний узел закрывается первым: rm -v владельца удалит и том его сокета."""
        require(re.fullmatch("[a-z]+", role), "Неизвестное имя узла")
        name = f"sql-learn-l4-{self.token}-{role}"
        image = self.images[major]
        upstream = None
        mounts = ["--mount", f"type=volume,dst={SOCKET}"]
        if source:
            require(source.docker is self, "Чужой источник")
            info = self.inspect(source.id, source.name)
            require(re.fullmatch("[0-9a-f]{64}", source.socket)
                    and info["State"]["Running"] and any(
                m["Destination"] == SOCKET and m.get("Name") == source.socket for m in info["Mounts"]),
                "Нет активного источника с ожидаемым сокетом")
            upstream = source.socket
            mounts += ["--mount", f"type=volume,src={upstream},dst={UPSTREAM},readonly"]
        cid = None
        try:
            result = self.call("create", "--name", name, "--label", f"{LABEL}={self.token}",
                               "--pull=never", "--user=postgres", "--init", "--network=none",
                               "--read-only", "--cap-drop=ALL", "--security-opt=no-new-privileges",
                               "--pids-limit=128", "--ipc=private",
                               "--tmpfs", "/tmp:size=512m,mode=1777,nosuid,nodev,noexec",
                               "--tmpfs", f"{VOLUMES[major]}:size=1m,nosuid,nodev,noexec",
                               *mounts, "--entrypoint=sleep", image, "900").decode().strip()
            require(re.fullmatch("[0-9a-f]{64}", result), "Docker не вернул полный ID контейнера")
            cid = result
            info = self.inspect(cid, name)
            socket = check_isolation(info, image, major, upstream)
            self.call("start", cid)
            yield Container(self, cid, name, major, socket)
        finally:
            self.remove(cid, name)
