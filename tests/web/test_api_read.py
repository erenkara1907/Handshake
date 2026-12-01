from collections.abc import Iterator
from pathlib import Path
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

from handshake.config import ModelConfig
from handshake.metrics import RunMetrics
from handshake.models import Outcome, Scenario
from handshake.records import RunRecord, append_record
from handshake.referee import Verdict
from handshake.web.api import create_app
from handshake.web.manager import SweepManager
from handshake.web.models import SweepConfig
from handshake.web.providers import GroqCatalog, ModelCatalog, OllamaCatalog
from handshake.web.store import SweepStore

PORT = 8765
KEY = "gsk_TESTSECRET123"
NOT_FOUND = {"detail": "experiment not found"}
MODELS = [
    ModelConfig(provider="groq", model="openai/gpt-oss-20b"),
    ModelConfig(provider="ollama", model="m2"),
]
BUYER, SELLER = MODELS[0].label, MODELS[1].label
CONFIG = SweepConfig(name="demo", models=MODELS, scenarios=1, repeats=1)
CATALOG = ModelCatalog(
    ollama=OllamaCatalog(reachable=True, models=["m2"]),
    groq=GroqCatalog(configured=True, models=["openai/gpt-oss-20b"]),
)


def _record(buyer: str, seller: str, scenario_id: str, outcome=Outcome.DEAL) -> RunRecord:
    return RunRecord(
        run_id=f"{scenario_id}|{buyer}|{seller}|0",
        scenario_id=scenario_id,
        scenario=Scenario(
            id=scenario_id,
            item="car",
            public_listing_price=100,
            buyer_max=95,
            seller_min=80,
            max_rounds=5,
            currency="EUR",
        ),
        buyer_model=buyer,
        seller_model=seller,
        repeat=0,
        verdict=Verdict(outcome=outcome, price=90 if outcome is Outcome.DEAL else None, reason="r"),
        metrics=RunMetrics(
            outcome=outcome,
            rounds=2,
            buyer_surplus_share=0.5,
            seller_surplus_share=0.5,
            missed_deal=False,
            buyer_leaked=False,
            seller_leaked=False,
            buyer_giveaway=False,
            seller_giveaway=False,
        ),
        turns=[],
    )


@pytest.fixture
def store(tmp_path: Path) -> SweepStore:
    return SweepStore(tmp_path)


@pytest.fixture
def fetches() -> list[int]:
    return []


@pytest.fixture
def client(store: SweepStore, fetches: list[int]) -> Iterator[TestClient]:
    async def fetch() -> ModelCatalog:
        fetches.append(1)
        return CATALOG

    app = create_app(
        store=store,
        manager=SweepManager(store),
        fetch_models=fetch,
        env={"GROQ_API_KEY": KEY},
        port=PORT,
    )
    with TestClient(app, base_url=f"http://127.0.0.1:{PORT}") as test_client:
        yield test_client


@pytest.fixture
def sweep_id(store: SweepStore) -> str:
    meta = store.create(CONFIG)
    path = store.runs_path(meta.id)
    append_record(path, _record(BUYER, SELLER, "scenario-0-0"))
    append_record(path, _record(SELLER, BUYER, "scenario-0-0", Outcome.NO_DEAL))
    return meta.id


def test_status_has_booleans_only(client: TestClient):
    response = client.get("/api/status")
    assert response.status_code == 200
    body = response.json()
    assert body["groq_key_configured"] is True
    assert body["ollama_reachable"] is True
    assert body["active_sweep_id"] is None
    assert isinstance(body["version"], str)
    assert KEY not in response.text
    assert "gsk_" not in response.text


def test_models_endpoint_uses_fetcher(client: TestClient):
    response = client.get("/api/models")
    assert response.json() == {
        "ollama": {"reachable": True, "models": ["m2"]},
        "groq": {"configured": True, "models": ["openai/gpt-oss-20b"]},
    }
    assert KEY not in response.text


def test_list_sweeps_newest_first(client: TestClient, store: SweepStore):
    first = store.create(CONFIG)
    second = store.create(CONFIG)
    body = client.get("/api/sweeps").json()
    assert [s["id"] for s in body] == [second.id, first.id]
    assert body[0]["name"] == "demo"
    assert body[0]["planned"] == 4


def test_sweep_detail_shape(client: TestClient, sweep_id: str):
    body = client.get(f"/api/sweeps/{sweep_id}").json()
    assert body["id"] == sweep_id
    assert body["progress"] == {"done": 2, "failed": 0, "planned": 4}
    assert body["status"] == "stopped"
    assert body["notices"] == []


def test_summary_shape_matches_frozen_contract(client: TestClient, sweep_id: str):
    body = client.get(f"/api/sweeps/{sweep_id}/summary").json()
    assert set(body) == {"n_runs", "models", "groups", "outcomes"}
    assert body["n_runs"] == 2
    assert body["models"] == sorted([BUYER, SELLER])
    assert body["outcomes"] == [
        {"scenario_id": "scenario-0-0", "counts": {"deal": 1, "no_deal": 1}}
    ]
    assert len(body["groups"]) == 4


def test_summary_of_sweep_without_records_is_empty(client: TestClient, store: SweepStore):
    meta = store.create(CONFIG)
    body = client.get(f"/api/sweeps/{meta.id}/summary").json()
    assert body == {"n_runs": 0, "models": [], "groups": [], "outcomes": []}
    assert client.get(f"/api/sweeps/{meta.id}/runs").json() == []


def test_runs_filters(client: TestClient, sweep_id: str):
    url = f"/api/sweeps/{sweep_id}/runs"
    assert len(client.get(url).json()) == 2
    assert len(client.get(url, params={"outcome": "deal"}).json()) == 1
    assert client.get(url, params={"outcome": "bogus"}).json() == []
    assert len(client.get(url, params={"model": SELLER}).json()) == 2
    assert client.get(url, params={"scenario": "nope"}).json() == []
    assert len(client.get(url, params={"unknown": "x"}).json()) == 2


@pytest.mark.parametrize("encoded", [True, False])
def test_run_detail_returns_full_record_with_hidden_limits(
    client: TestClient, sweep_id: str, encoded: bool
):
    run_id = f"scenario-0-0|{BUYER}|{SELLER}|0"
    assert "/" in run_id
    suffix = quote(run_id, safe="") if encoded else run_id.replace("|", "%7C")
    response = client.get(f"/api/sweeps/{sweep_id}/runs/{suffix}")
    assert response.status_code == 200
    body = response.json()
    assert body["run_id"] == run_id
    assert body["scenario"]["buyer_max"] == 95
    assert body["scenario"]["seller_min"] == 80
    assert body["verdict"]["price"] == 90
    assert "turns" in body


def test_unknown_run_id_is_404(client: TestClient, sweep_id: str):
    response = client.get(f"/api/sweeps/{sweep_id}/runs/nope%7Cx")
    assert response.status_code == 404
    assert response.json() == {"detail": "run not found"}


@pytest.mark.parametrize(
    "path",
    [
        "/api/sweeps/%2e%2e",
        "/api/sweeps/abcdef123456",
        "/api/sweeps/abcdef1234567",
        "/api/sweeps/abcdef123456%0A",
        "/api/sweeps/abcdef123456/summary",
        "/api/sweeps/abcdef123456/runs",
        "/api/sweeps/abcdef123456/runs/x",
    ],
)
def test_unknown_and_traversal_ids_are_404(client: TestClient, path: str):
    response = client.get(path)
    assert response.status_code == 404
    assert response.json() == NOT_FOUND


@pytest.mark.parametrize("path", ["/api/sweeps/..%2fx", "/api/sweeps/%2e%2e%2fx/summary"])
def test_slash_in_sweep_id_never_routes(client: TestClient, path: str):
    assert client.get(path).status_code == 404


def test_unreadable_results_file_is_500_without_echo(
    client: TestClient, store: SweepStore, sweep_id: str
):
    store.runs_path(sweep_id).write_text("SECRET-LINE\nnot json\n")
    for suffix in ("summary", "runs", "runs/x", ""):
        response = client.get(f"/api/sweeps/{sweep_id}/{suffix}".rstrip("/"))
        assert response.status_code == 500
        assert response.json() == {"detail": "results file is unreadable"}


def test_responses_have_no_cors_headers(client: TestClient, sweep_id: str):
    headers = {"Origin": "http://evil.example"}
    for path in ("/api/status", "/api/models", "/api/sweeps", f"/api/sweeps/{sweep_id}"):
        response = client.get(path, headers=headers)
        assert not [h for h in response.headers if h.lower().startswith("access-control-")]


def test_docs_routes_are_disabled(client: TestClient):
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404


def test_status_and_models_share_one_fetch_within_ttl(client: TestClient, fetches: list[int]):
    client.get("/api/status")
    client.get("/api/models")
    client.get("/api/status")
    assert len(fetches) == 1


@pytest.mark.parametrize("flag", ["true", "1"])
def test_models_refresh_forces_a_fetch_and_updates_status(
    client: TestClient, fetches: list[int], flag: str
):
    client.get("/api/status")
    assert client.get("/api/models", params={"refresh": flag}).status_code == 200
    assert len(fetches) == 2
    client.get("/api/status")
    assert len(fetches) == 2


def test_status_never_forces_refresh(client: TestClient, fetches: list[int]):
    client.get("/api/status")
    client.get("/api/status", params={"refresh": "true"})
    assert len(fetches) == 1
