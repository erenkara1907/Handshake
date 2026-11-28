import os
import time
from pathlib import Path
from typing import Any

import pytest
from typer.testing import CliRunner

from handshake import cli
from handshake.cli import app

runner = CliRunner()


@pytest.fixture
def calls(monkeypatch: pytest.MonkeyPatch) -> dict[str, Any]:
    seen: dict[str, Any] = {"opened": []}

    def fake_run(application: Any, **kwargs: Any) -> None:
        seen["app"] = application
        seen["kwargs"] = kwargs
        time.sleep(0.15)

    monkeypatch.setattr(cli.uvicorn, "run", fake_run)
    monkeypatch.setattr(cli.webbrowser, "open", lambda url: seen["opened"].append(url))
    monkeypatch.setattr(cli, "BROWSER_DELAY_S", 0.01)
    return seen


def _web(tmp_path: Path, *extra: str):
    return runner.invoke(app, ["web", "--data-dir", str(tmp_path / "d"), *extra])


def test_web_command_binds_loopback_and_prints_url(tmp_path: Path, calls: dict[str, Any]) -> None:
    result = _web(tmp_path, "--port", "8123", "--no-open")

    assert result.exit_code == 0
    assert calls["kwargs"]["host"] == "127.0.0.1"
    assert calls["kwargs"]["port"] == 8123
    assert "http://127.0.0.1:8123" in result.output
    assert calls["opened"] == []


def test_web_command_opens_browser_by_default(tmp_path: Path, calls: dict[str, Any]) -> None:
    _web(tmp_path)

    assert calls["opened"] == ["http://127.0.0.1:8000/"]


def test_web_command_has_no_host_option(tmp_path: Path, calls: dict[str, Any]) -> None:
    result = _web(tmp_path, "--host", "0.0.0.0")

    assert result.exit_code != 0
    assert "kwargs" not in calls


@pytest.mark.parametrize("port", ["0", "65536"])
def test_web_command_rejects_out_of_range_port(
    tmp_path: Path, calls: dict[str, Any], port: str
) -> None:
    assert _web(tmp_path, "--port", port).exit_code != 0


def test_web_command_rejects_bad_dev_origin(tmp_path: Path, calls: dict[str, Any]) -> None:
    result = _web(tmp_path, "--dev-origin", "http://localhost:5173/x", "--no-open")

    assert result.exit_code == 1
    assert "dev origin" in result.output
    assert "kwargs" not in calls


def test_web_command_loads_dotenv(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, calls: dict[str, Any]
) -> None:
    (tmp_path / ".env").write_text("GROQ_API_KEY=key-from-dotenv\n")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("GROQ_API_KEY", "placeholder")
    monkeypatch.delenv("GROQ_API_KEY")

    result = _web(tmp_path, "--no-open")

    assert result.exit_code == 0
    assert os.environ["GROQ_API_KEY"] == "key-from-dotenv"
    assert "key-from-dotenv" not in result.output
