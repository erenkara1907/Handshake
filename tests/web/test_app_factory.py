import json
import stat
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from handshake.runner import RunSpec
from handshake.web import app_factory
from handshake.web.app_factory import build_app
from handshake.web.providers import GroqCatalog, ModelCatalog, OllamaCatalog

PORT = 8765
BASE = f"http://127.0.0.1:{PORT}"
SECRET = "gsk_TESTSECRET1234567890"
ENV = {"GROQ_API_KEY": SECRET}
HEADERS = {"Origin": BASE, "X-Handshake-Client": "web", "Content-Type": "application/json"}
BODY = {
    "models": [{"provider": "ollama", "model": "a"}, {"provider": "ollama", "model": "b"}],
    "scenarios": 1,
    "repeats": 1,
}
CATALOG = ModelCatalog(
    ollama=OllamaCatalog(reachable=False, models=[]),
    groq=GroqCatalog(configured=True, models=[]),
)
INDEX = "<!doctype html><title>app</title>"


async def _catalog() -> ModelCatalog:
    return CATALOG


async def _never(_spec: RunSpec) -> Any:
    raise AssertionError("not expected to run")


@pytest.fixture
def static_dir(tmp_path: Path) -> Path:
    root = tmp_path / "dist"
    (root / "assets").mkdir(parents=True)
    (root / "index.html").write_text(INDEX)
    (root / "assets" / "app.js").write_text("console.log(1)")
    (root / "assets" / "app.css").write_text("a{}")
    (root / "favicon.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>")
    (tmp_path / "secret.txt").write_text("TOP-SECRET")
    (root / "leak.txt").symlink_to(tmp_path / "secret.txt")
    return root


def _client(tmp_path: Path, static: Path | None, **kw: Any) -> TestClient:
    app = build_app(
        tmp_path / "data",
        PORT,
        static_dir=static,
        execute=kw.pop("execute", _never),
        fetch_models=kw.pop("fetch_models", _catalog),
        env=kw.pop("env", ENV),
        **kw,
    )
    return TestClient(app, base_url=BASE)


def test_startup_marks_running_sweeps_interrupted(tmp_path: Path) -> None:
    with _client(tmp_path, None) as seed:
        sweep_id = seed.post("/api/sweeps", content=json.dumps(BODY), headers=HEADERS).json()["id"]
    meta_path = tmp_path / "data" / "sweeps" / sweep_id / "sweep.json"
    meta = json.loads(meta_path.read_text())
    meta["status"] = "running"
    meta_path.write_text(json.dumps(meta))

    with _client(tmp_path, None) as restarted:
        detail = restarted.get(f"/api/sweeps/{sweep_id}").json()

    assert detail["status"] == "interrupted"


def test_spa_fallback_serves_index_for_unknown_routes_but_not_api(
    tmp_path: Path, static_dir: Path
) -> None:
    with _client(tmp_path, static_dir) as client:
        page = client.get("/experiments/abc")
        root = client.get("/")
        api = client.get("/api/nope")

    assert page.status_code == 200
    assert page.text == INDEX
    assert page.headers["cache-control"] == "no-cache"
    assert root.text == INDEX
    assert api.status_code == 404
    assert api.json() == {"detail": "Not Found"}


def test_missing_static_dir_serves_build_hint(tmp_path: Path) -> None:
    for static in (None, tmp_path / "absent"):
        with _client(tmp_path, static) as client:
            response = client.get("/")

        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/html")
        assert "npm install && npm run build" in response.text


def test_static_files_are_served_with_correct_types(tmp_path: Path, static_dir: Path) -> None:
    with _client(tmp_path, static_dir) as client:
        js = client.get("/assets/app.js")
        css = client.get("/assets/app.css")
        svg = client.get("/favicon.svg")

    assert js.text == "console.log(1)"
    assert "javascript" in js.headers["content-type"]
    assert css.headers["content-type"].startswith("text/css")
    assert svg.headers["content-type"].startswith("image/svg+xml")


@pytest.mark.parametrize(
    "path",
    [
        "/..%2fsecret.txt",
        "/..%2f..%2fpyproject.toml",
        "/%2e%2e/secret.txt",
        "/%2e%2e%2fsecret.txt",
        "/assets/..%2f..%2fsecret.txt",
        "//etc/passwd",
        "/%2fetc%2fpasswd",
        "/leak.txt",
    ],
)
def test_path_traversal_in_static_is_blocked(tmp_path: Path, static_dir: Path, path: str) -> None:
    with _client(tmp_path, static_dir) as client:
        response = client.get(path)

    assert "TOP-SECRET" not in response.text
    assert "[project]" not in response.text
    assert response.status_code == 200
    assert response.text == INDEX


def test_non_get_on_static_paths_is_not_served(tmp_path: Path, static_dir: Path) -> None:
    with _client(tmp_path, static_dir) as client:
        response = client.post("/assets/app.js", headers=HEADERS)

    assert response.status_code in (404, 405)
    assert "console.log" not in response.text


def test_failure_message_with_key_is_redacted_even_across_the_cut(tmp_path: Path) -> None:
    async def failing(_spec: RunSpec) -> Any:
        raise RuntimeError("x" * 290 + SECRET)

    with _client(tmp_path, None, execute=failing) as client:
        sweep_id = client.post("/api/sweeps", content=json.dumps(BODY), headers=HEADERS).json()[
            "id"
        ]
        for _ in range(200):
            detail = client.get(f"/api/sweeps/{sweep_id}").json()
            if detail["notices"]:
                break
            client.get("/api/status")
        text = json.dumps(detail)

    assert detail["notices"]
    assert "[redacted]" in text
    assert SECRET not in text
    assert "TESTSECRET" not in text


class _SpyClient(httpx.AsyncClient):
    created: list["_SpyClient"] = []

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self.kwargs = kwargs
        self.created.append(self)


@pytest.fixture
def spy_client(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[_SpyClient]]:
    _SpyClient.created = []
    monkeypatch.setattr(app_factory.httpx, "AsyncClient", _SpyClient)
    yield _SpyClient.created


def test_http_client_never_follows_redirects_and_is_closed_at_shutdown(
    tmp_path: Path, spy_client: list[_SpyClient]
) -> None:
    app = build_app(tmp_path / "data", PORT, execute=_never, env=ENV)
    with TestClient(app, base_url=BASE):
        assert len(spy_client) == 1
        assert spy_client[0].kwargs["follow_redirects"] is False
        assert not spy_client[0].is_closed

    assert spy_client[0].is_closed


def test_data_dir_is_created(tmp_path: Path) -> None:
    with _client(tmp_path, None):
        pass

    assert (tmp_path / "data").is_dir()


@pytest.mark.parametrize(
    "origin", ["http://localhost:5173/", "ftp://localhost", "localhost:5173", "http://h/p?q=1", ""]
)
def test_invalid_dev_origin_is_rejected(origin: str) -> None:
    with pytest.raises(ValueError, match="dev origin"):
        app_factory.validate_dev_origin(origin)


def test_valid_dev_origin_is_accepted() -> None:
    assert app_factory.validate_dev_origin("http://localhost:5173") == "http://localhost:5173"


@pytest.mark.parametrize(
    "path", ["/.env", "/%2eenv", "/.git/config", "/sub/.secret", "/.well-known/x"]
)
def test_dotfiles_in_static_dir_are_not_served(tmp_path: Path, static_dir: Path, path: str) -> None:
    (static_dir / ".env").write_text(f"GROQ_API_KEY={SECRET}")
    (static_dir / ".git").mkdir()
    (static_dir / ".git" / "config").write_text(SECRET)
    (static_dir / "sub").mkdir()
    (static_dir / "sub" / ".secret").write_text(SECRET)
    (static_dir / ".well-known").mkdir()
    (static_dir / ".well-known" / "x").write_text(SECRET)

    with _client(tmp_path, static_dir) as client:
        response = client.get(path)

    assert response.text == INDEX


def test_dots_inside_names_and_directories_are_unaffected(tmp_path: Path, static_dir: Path) -> None:
    (static_dir / "a.b.js").write_text("x=1")

    with _client(tmp_path, static_dir) as client:
        assert client.get("/a.b.js").text == "x=1"
        assert client.get("/assets/").text == INDEX
        assert client.get("/assets/app.js").text == "console.log(1)"


def test_overlong_path_falls_back_to_index(tmp_path: Path, static_dir: Path) -> None:
    with _client(tmp_path, static_dir) as client:
        response = client.get("/" + "a" * 5000)

    assert response.status_code == 200
    assert response.text == INDEX


def test_client_is_closed_even_if_manager_close_raises(
    tmp_path: Path, spy_client: list[_SpyClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    async def boom(_self: object) -> None:
        raise RuntimeError("close failed")

    monkeypatch.setattr(app_factory.SweepManager, "aclose", boom)
    app = build_app(tmp_path / "data", PORT, execute=_never, env=ENV)
    with pytest.raises(RuntimeError, match="close failed"), TestClient(app, base_url=BASE):
        pass

    assert spy_client[0].is_closed


def test_data_dir_is_created_private(tmp_path: Path) -> None:
    with _client(tmp_path, None):
        pass

    assert stat.S_IMODE((tmp_path / "data").stat().st_mode) == 0o700
