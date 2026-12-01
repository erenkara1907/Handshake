import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from handshake.web.security import CLIENT_HEADER, CLIENT_HEADER_VALUE, install_security

PORT = 8765
ORIGIN_IP = f"http://127.0.0.1:{PORT}"
ORIGIN_LOCALHOST = f"http://localhost:{PORT}"
DEV_ORIGIN = "http://localhost:5173"
EVIL = "http://evil.example"
GOOD = {"Origin": ORIGIN_IP, CLIENT_HEADER: CLIENT_HEADER_VALUE}
JSON_CT = {"Content-Type": "application/json"}
ORIGIN_DENIED = {"detail": "origin not allowed"}


def _build(dev_origin: str | None = None) -> tuple[TestClient, list[str]]:
    calls: list[str] = []
    app = FastAPI()

    @app.get("/ping")
    def ping() -> dict[str, bool]:
        calls.append("get")
        return {"ok": True}

    @app.post("/act")
    async def act() -> dict[str, bool]:
        calls.append("post")
        return {"ok": True}

    @app.delete("/thing")
    def remove() -> dict[str, bool]:
        calls.append("delete")
        return {"ok": True}

    install_security(app, port=PORT, dev_origin=dev_origin)
    return TestClient(app, base_url=ORIGIN_IP), calls


@pytest.fixture
def env() -> tuple[TestClient, list[str]]:
    return _build()


def test_get_needs_no_origin(env):
    client, calls = env
    assert client.get("/ping").status_code == 200
    assert calls == ["get"]


def test_post_without_origin_is_403(env):
    client, calls = env
    r = client.post("/act", headers={CLIENT_HEADER: CLIENT_HEADER_VALUE})
    assert r.status_code == 403
    assert r.json() == ORIGIN_DENIED
    assert calls == []


def test_post_with_foreign_origin_is_403(env):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Origin": EVIL})
    assert r.status_code == 403
    assert r.json() == ORIGIN_DENIED
    assert calls == []


@pytest.mark.parametrize(
    "origin",
    [
        "null",
        "",
        f"http://127.0.0.1:{PORT}.evil.example",
        f"http://evil127.0.0.1:{PORT}",
        f"http://127.0.0.1:{PORT}/",
        f"http://127.0.0.1:{PORT}/x",
        f"https://127.0.0.1:{PORT}",
        "http://127.0.0.1:9999",
        "http://127.0.0.1",
        f"http://LOCALHOST:{PORT}",
        f" {ORIGIN_IP}",
    ],
)
def test_inexact_origin_is_403(env, origin):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Origin": origin})
    assert r.status_code == 403
    assert r.json() == ORIGIN_DENIED
    assert calls == []


def test_null_origin_is_403(env):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Origin": "null"})
    assert r.status_code == 403
    assert calls == []


def test_duplicate_origin_headers_are_403(env):
    client, calls = env
    r = client.post(
        "/act",
        headers=[
            ("Origin", ORIGIN_IP),
            ("Origin", EVIL),
            (CLIENT_HEADER, CLIENT_HEADER_VALUE),
        ],
    )
    assert r.status_code == 403
    assert calls == []


def test_post_without_client_header_is_403(env):
    client, calls = env
    r = client.post("/act", headers={"Origin": ORIGIN_IP})
    assert r.status_code == 403
    assert r.json() == {"detail": "missing client header"}
    assert calls == []


def test_post_with_wrong_client_header_value_is_403(env):
    client, calls = env
    r = client.post("/act", headers={"Origin": ORIGIN_IP, CLIENT_HEADER: "other"})
    assert r.status_code == 403
    assert calls == []


def test_post_with_text_plain_is_415(env):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Content-Type": "text/plain"}, content=b"{}")
    assert r.status_code == 415
    assert r.json() == {"detail": "content type must be application/json"}
    assert calls == []


def test_post_with_body_and_no_content_type_is_415(env):
    client, calls = env
    r = client.post("/act", headers=GOOD, content=b"{}")
    assert r.status_code == 415
    assert calls == []


def test_chunked_body_without_json_type_is_415(env):
    client, calls = env

    def body():
        yield b"{}"

    r = client.post("/act", headers={**GOOD, "Content-Type": "text/plain"}, content=body())
    assert r.status_code == 415
    assert calls == []


@pytest.mark.parametrize("origin", [ORIGIN_IP, ORIGIN_LOCALHOST])
def test_post_with_same_origin_and_header_succeeds(env, origin):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Origin": origin, **JSON_CT}, content=b"{}")
    assert r.status_code == 200
    assert calls == ["post"]


@pytest.mark.parametrize(
    "content_type",
    ["application/json; charset=utf-8", "Application/JSON", "application/json ;charset=utf-8"],
)
def test_json_content_type_variants_accepted(env, content_type):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Content-Type": content_type}, content=b"{}")
    assert r.status_code == 200
    assert calls == ["post"]


def test_bodyless_post_without_content_type_succeeds(env):
    client, calls = env
    r = client.post("/act", headers=GOOD)
    assert r.status_code == 200
    assert calls == ["post"]


def test_foreign_host_header_is_rejected(env):
    client, calls = env
    r = client.post("/act", headers={**GOOD, "Host": "evil.example"})
    assert r.status_code == 400
    assert client.get("/ping", headers={"Host": "evil.example"}).status_code == 400
    assert calls == []


def test_host_check_runs_before_origin_check(env):
    client, _ = env
    r = client.post("/act", headers={"Host": "evil.example"})
    assert r.status_code == 400


def test_dev_origin_allowed_only_when_configured():
    client, calls = _build()
    r = client.post("/act", headers={**GOOD, "Origin": DEV_ORIGIN})
    assert r.status_code == 403
    assert calls == []

    client, calls = _build(dev_origin=DEV_ORIGIN)
    r = client.post("/act", headers={**GOOD, "Origin": DEV_ORIGIN})
    assert r.status_code == 200
    assert calls == ["post"]


def test_empty_dev_origin_means_none_and_never_allows_an_empty_origin():
    client, calls = _build(dev_origin="")
    r = client.post("/act", headers={**GOOD, "Origin": ""})
    assert r.status_code == 403
    assert calls == []


def test_dev_origin_match_is_exact():
    client, calls = _build(dev_origin=DEV_ORIGIN)
    r = client.post("/act", headers={**GOOD, "Origin": DEV_ORIGIN + ".evil.example"})
    assert r.status_code == 403
    assert calls == []


def test_delete_is_guarded_like_post(env):
    client, calls = env
    assert client.delete("/thing").status_code == 403
    foreign = {"Origin": EVIL, CLIENT_HEADER: CLIENT_HEADER_VALUE}
    assert client.delete("/thing", headers=foreign).status_code == 403
    assert client.delete("/thing", headers={"Origin": ORIGIN_IP}).status_code == 403
    assert calls == []
    assert client.delete("/thing", headers=GOOD).status_code == 200
    assert calls == ["delete"]


def test_preflight_gets_no_cors_headers(env):
    client, calls = env
    r = client.options(
        "/act",
        headers={"Origin": EVIL, "Access-Control-Request-Method": "POST"},
    )
    assert not any(k.lower().startswith("access-control-") for k in r.headers)
    assert calls == []
