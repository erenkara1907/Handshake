import json
import os
import signal
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx

SCRIPT = """
import asyncio, subprocess, sys
from handshake import cli

async def slow_execute(spec):
    child = subprocess.Popen(["sleep", "300"])
    open("child.pid", "w").write(str(child.pid))
    try:
        await asyncio.sleep(300)
    finally:
        child.kill()

real = cli.build_app
cli.build_app = lambda *a, **k: real(*a, execute=slow_execute, **k)
cli.app(["web", "--no-open", "--port", sys.argv[1], "--data-dir", "data"])
"""
BODY = {"models": [{"provider": "ollama", "model": "m"}], "scenarios": 1, "repeats": 1}
START_TIMEOUT_S = 15
EXIT_TIMEOUT_S = 8


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _wait_for(check, what: str):
    deadline = time.monotonic() + START_TIMEOUT_S
    while time.monotonic() < deadline:
        value = check()
        if value:
            return value
        time.sleep(0.1)
    raise AssertionError(f"timed out waiting for {what}")


def _is_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


def _up(base: str) -> bool:
    try:
        return httpx.get(f"{base}/api/status").status_code == 200
    except httpx.HTTPError:
        return False


def test_sigint_with_open_event_stream_stops_server_and_sweep(tmp_path: Path) -> None:
    port = _free_port()
    base = f"http://127.0.0.1:{port}"
    proc = subprocess.Popen(
        [sys.executable, "-c", SCRIPT, str(port)],
        cwd=tmp_path,
        env={"PATH": "/usr/bin:/bin", "PYTHONPATH": ":".join(sys.path)},
        stderr=subprocess.DEVNULL,
    )
    try:
        _wait_for(lambda: _up(base), "server")
        headers = {"Origin": base, "X-Handshake-Client": "web"}
        sweep_id = httpx.post(f"{base}/api/sweeps", json=BODY, headers=headers).json()["id"]
        child_file = tmp_path / "child.pid"
        child_pid = int(_wait_for(lambda: child_file.exists() and child_file.read_text(), "child"))
        with httpx.stream("GET", f"{base}/api/sweeps/{sweep_id}/events", timeout=30) as stream:
            lines = stream.iter_lines()
            assert next(lines) == "event: snapshot"
            proc.send_signal(signal.SIGINT)
            assert proc.wait(timeout=EXIT_TIMEOUT_S) == 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()
    meta = json.loads((tmp_path / "data" / "sweeps" / sweep_id / "sweep.json").read_text())
    assert meta["status"] == "interrupted"
    _wait_for(lambda: not _is_alive(child_pid), "child to exit")
