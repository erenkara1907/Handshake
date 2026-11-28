import asyncio
from collections.abc import AsyncIterator, Awaitable, Callable, Mapping
from pathlib import Path

import httpx
import pytest

from handshake.config import ModelConfig
from handshake.metrics import RunMetrics
from handshake.models import Outcome
from handshake.records import RunRecord
from handshake.referee import Verdict
from handshake.runner import RunSpec
from handshake.web.api import create_app
from handshake.web.events import Event, EventBus
from handshake.web.manager import SweepManager
from handshake.web.providers import GroqCatalog, ModelCatalog, OllamaCatalog
from handshake.web.store import SweepStore

PORT = 8765
ORIGIN = f"http://127.0.0.1:{PORT}"
SECRET = "gsk_TESTSECRET1234567890"
ENV = {"GROQ_API_KEY": SECRET}
CATALOG = ModelCatalog(
    ollama=OllamaCatalog(reachable=True, models=["a"]),
    groq=GroqCatalog(configured=True, models=[]),
)
MODELS = [
    ModelConfig(provider="ollama", model="a"),
    ModelConfig(provider="ollama", model="b"),
]
CONFIG_BODY = {"models": [m.model_dump() for m in MODELS], "scenarios": 1, "repeats": 1}
WRITE_HEADERS = {
    "Origin": ORIGIN,
    "X-Handshake-Client": "web",
    "Content-Type": "application/json",
}


class SpyBus(EventBus):
    def __init__(self) -> None:
        super().__init__()
        self.events: list[Event] = []

    def publish(self, sweep_id: str, event: Event) -> None:
        self.events.append(event)
        super().publish(sweep_id, event)


def make_record(spec: RunSpec) -> RunRecord:
    outcome = Outcome.DEAL
    return RunRecord(
        run_id=spec.run_id,
        scenario_id=spec.scenario.id,
        scenario=spec.scenario,
        buyer_model=spec.buyer_model.label,
        seller_model=spec.seller_model.label,
        repeat=spec.repeat,
        verdict=Verdict(outcome=outcome, price=None, reason="r"),
        metrics=RunMetrics(
            outcome=outcome,
            rounds=1,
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


async def _catalog() -> ModelCatalog:
    return CATALOG


@pytest.fixture
def store(tmp_path: Path) -> SweepStore:
    return SweepStore(tmp_path)


@pytest.fixture
def bus() -> SpyBus:
    return SpyBus()


@pytest.fixture
def gate() -> asyncio.Event:
    return asyncio.Event()


@pytest.fixture
async def manager(
    store: SweepStore, bus: SpyBus, gate: asyncio.Event
) -> AsyncIterator[SweepManager]:
    async def gated(spec: RunSpec) -> RunRecord:
        await gate.wait()
        return make_record(spec)

    sweeps = SweepManager(store, gated, bus)
    yield sweeps
    await sweeps.aclose()


@pytest.fixture
def make_app(
    store: SweepStore,
) -> Callable[..., object]:
    def build(manager: SweepManager, env: Mapping[str, str] = ENV, keepalive_s: float = 15.0):
        return create_app(
            store=store,
            manager=manager,
            fetch_models=_catalog,
            env=env,
            port=PORT,
            sse_keepalive_s=keepalive_s,
        )

    return build


async def wait_idle(manager: SweepManager, timeout_s: float = 2) -> None:
    async def poll() -> None:
        while manager.active_id() is not None:
            await asyncio.sleep(0.005)

    await asyncio.wait_for(poll(), timeout=timeout_s)


Waiter = Callable[[SweepManager], Awaitable[None]]


@pytest.fixture
def idle() -> Waiter:
    return wait_idle


@pytest.fixture
async def client(
    manager: SweepManager, make_app: Callable[..., object]
) -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=make_app(manager))
    async with httpx.AsyncClient(transport=transport, base_url=ORIGIN) as http:
        yield http
