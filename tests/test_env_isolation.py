"""litellm must never read a .env on its own: the CLI's explicit load_dotenv is the only source."""

import os
import subprocess
import sys
from pathlib import Path

PROBE = """
import os
import dotenv

calls = []
original = dotenv.load_dotenv
dotenv.load_dotenv = lambda *a, **k: calls.append((a, k)) or original(*a, **k)

import handshake  # noqa: E402,F401
from handshake.logging_setup import configure_logging  # noqa: E402

configure_logging(os.environ)
import litellm  # noqa: E402,F401

has_key = "GROQ_API_KEY" in os.environ
print("key" if has_key else "nokey", len(calls), os.environ.get("LITELLM_MODE"))
"""


def _probe(cwd: Path, extra_env: dict[str, str] | None = None) -> list[str]:
    env = {k: v for k, v in os.environ.items() if k not in {"GROQ_API_KEY", "LITELLM_MODE"}}
    env.update(extra_env or {})
    result = subprocess.run(
        [sys.executable, "-c", PROBE], cwd=cwd, env=env, capture_output=True, text=True, check=True
    )
    return result.stdout.split()


def test_unset_key_stays_unset_with_a_dotenv_in_cwd_and_parent(tmp_path: Path) -> None:
    (tmp_path / ".env").write_text("GROQ_API_KEY=gsk_FROMPARENTDOTENV\n")
    cwd = tmp_path / "child"
    cwd.mkdir()
    (cwd / ".env").write_text("GROQ_API_KEY=gsk_FROMCWDDOTENV\n")
    assert _probe(cwd) == ["nokey", "0", "PRODUCTION"]


def test_an_explicit_litellm_mode_is_respected(tmp_path: Path) -> None:
    assert _probe(tmp_path, {"LITELLM_MODE": "CUSTOM"})[2] == "CUSTOM"
