import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx

KEY = "gsk_REALKEYREALKEY999"
SCRIPT = """
import sys
from handshake import cli
from handshake.web.app_factory import build_app

async def boom():
    raise RuntimeError("upstream said bad key " + sys.argv[1])

real = cli.build_app
cli.build_app = lambda *a, **k: real(*a, fetch_models=boom, **k)
cli.app(["web", "--no-open", "--port", sys.argv[2], "--data-dir", "data"])
"""


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def test_real_uvicorn_error_logs_are_redacted(tmp_path: Path) -> None:
    port = _free_port()
    env = {"PATH": "/usr/bin:/bin", "GROQ_API_KEY": KEY}
    proc = subprocess.Popen(
        [sys.executable, "-c", SCRIPT, KEY, str(port)],
        cwd=tmp_path,
        env={**env, "PYTHONPATH": ":".join(sys.path)},
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            try:
                status = httpx.get(f"http://127.0.0.1:{port}/api/status").status_code
                break
            except httpx.HTTPError:
                time.sleep(0.1)
        else:
            raise AssertionError("server did not start")
    finally:
        proc.terminate()
        _, stderr = proc.communicate(timeout=15)

    assert status == 500
    assert "[redacted]" in stderr
    assert KEY not in stderr
    assert "REALKEY" not in stderr
