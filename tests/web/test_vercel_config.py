"""Guard for the demo deploy config: output dir, SPA fallback and security headers."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
PACKAGE = json.loads((ROOT / "web" / "package.json").read_text(encoding="utf-8"))


def _headers(source: str) -> dict[str, str]:
    block = next(h for h in CONFIG["headers"] if h["source"] == source)
    return {item["key"]: item["value"] for item in block["headers"]}


def _csp() -> dict[str, str]:
    value = _headers("/(.*)")["Content-Security-Policy"]
    pairs = (part.strip().split(" ", 1) for part in value.split(";") if part.strip())
    return {name: rest for name, rest in pairs}


def test_builds_the_demo_into_the_published_dir() -> None:
    assert "npm run build:demo" in CONFIG["buildCommand"]
    out_dir = CONFIG["outputDirectory"].removeprefix("web/")
    assert f"--outDir {out_dir}" in PACKAGE["scripts"]["build:demo"]
    assert PACKAGE["scripts"]["build"] == "tsc --noEmit && vite build"


def test_spa_fallback_never_shadows_built_assets() -> None:
    (rewrite,) = CONFIG["rewrites"]
    assert rewrite["destination"] == "/index.html"
    pattern = re.compile(f"^{rewrite['source']}$")
    assert pattern.match("/experiments/5a3c9e1f0b72/runs/a%7Cb%3Ac")
    assert not pattern.match("/assets/index-abc123.js")


def test_csp_is_strict() -> None:
    csp = _csp()
    assert csp["default-src"] == "'self'"
    assert csp["script-src"] == "'self'"
    assert csp["style-src"] == "'self'"
    assert csp["connect-src"] == "'self'"
    assert csp["frame-ancestors"] == "'none'"
    assert csp["form-action"] == "'none'"
    assert csp["base-uri"] == "'self'"
    assert all("unsafe" not in rest for rest in csp.values())


def test_other_security_and_cache_headers() -> None:
    headers = _headers("/(.*)")
    assert headers["X-Content-Type-Options"] == "nosniff"
    assert headers["Referrer-Policy"] == "no-referrer"
    assert headers["X-Frame-Options"] == "DENY"
    assert "camera=()" in headers["Permissions-Policy"]
    assert "immutable" in _headers("/assets/(.*)")["Cache-Control"]


def test_upload_and_repo_skip_local_secrets() -> None:
    ignored = set((ROOT / ".vercelignore").read_text(encoding="utf-8").splitlines())
    required = {"/.env", "/.env.*", "/groq.toml", "/src/", "/tests/", "/docs/", "/.superpowers/"}
    assert required <= ignored
    assert "groq.toml" in (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
