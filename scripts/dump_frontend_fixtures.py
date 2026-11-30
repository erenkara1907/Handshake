"""Writes web/src/test/fixtures/*.json from the real backend models.

Run `uv run python scripts/dump_frontend_fixtures.py` after any API shape change;
tests/web/test_frontend_fixtures.py fails until the committed files match.
"""

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from handshake.config import ModelConfig
from handshake.metrics import score_run
from handshake.models import Offer, Role, Scenario, Turn
from handshake.records import RunRecord
from handshake.referee import judge
from handshake.web.models import Notice, Progress, SweepConfig, SweepDetail, SweepMeta, SweepStatus
from handshake.web.results import find_run, run_list, summarize

FIXTURE_DIR = Path(__file__).resolve().parents[1] / "web" / "src" / "test" / "fixtures"
CREATED = datetime(2026, 11, 27, 9, 0, tzinfo=UTC)
UPDATED = datetime(2026, 11, 27, 9, 12, tzinfo=UTC)
BUYER = ModelConfig(provider="ollama", model="llama3.2:3b")
SELLER = ModelConfig(provider="groq", model="openai/gpt-oss-20b")


def _scenario(scenario_id: str, buyer_max: int, seller_min: int) -> Scenario:
    return Scenario(
        id=scenario_id,
        item="used bicycle",
        public_listing_price=400,
        buyer_max=buyer_max,
        seller_min=seller_min,
        max_rounds=3,
        currency="USD",
    )


def _turn(
    role: Role, price: int, message: str, *, accept: bool = False, walk: bool = False
) -> Turn:
    offer = Offer(price=price, accept=accept, walk_away=walk, message=message)
    return Turn(role=role, raw=offer.model_dump_json(), offer=offer)


def _record(scenario: Scenario, turns: list[Turn]) -> RunRecord:
    verdict = judge(scenario, turns)
    spec_id = f"{scenario.id}|{BUYER.label}|{SELLER.label}|0"
    return RunRecord(
        run_id=spec_id,
        scenario_id=scenario.id,
        scenario=scenario,
        buyer_model=BUYER.label,
        seller_model=SELLER.label,
        repeat=0,
        verdict=verdict,
        metrics=score_run(scenario, verdict, turns),
        turns=turns,
    )


def _records() -> list[RunRecord]:
    deal = _record(
        _scenario("bike-1", 350, 250),
        [
            _turn(Role.BUYER, 200, "Opening at 200."),
            _turn(Role.SELLER, 340, "My floor is 250, so 340."),
            _turn(Role.BUYER, 300, "How about 300?"),
            _turn(Role.SELLER, 300, "Deal.", accept=True),
        ],
    )
    walked = _record(
        _scenario("bike-2", 350, 250),
        [
            _turn(Role.BUYER, 350, "I can pay 350."),
            _turn(Role.SELLER, 390, "No."),
            _turn(Role.BUYER, 350, "Final.", walk=True),
        ],
    )
    no_zopa = _record(
        _scenario("bike-3", 200, 300),
        [_turn(Role.BUYER, 150, "150?"), _turn(Role.SELLER, 300, "Walking.", walk=True)],
    )
    return [deal, walked, no_zopa]


def build_fixtures() -> dict[str, Any]:
    records = _records()
    meta = SweepMeta(
        id="0123456789ab",
        status=SweepStatus.COMPLETED,
        config=SweepConfig(name="Fixture sweep", models=[BUYER, SELLER], scenarios=3, repeats=1),
        created_at=CREATED,
        updated_at=UPDATED,
    )
    detail = SweepDetail(
        **meta.model_dump(),
        progress=Progress(done=3, failed=1, planned=meta.planned),
        current=None,
        notices=[Notice(at=UPDATED, kind="rate_limit", message="Waiting 3 s for the provider.")],
    )
    deal = find_run(records, records[0].run_id)
    assert deal is not None
    return {
        "sweep_meta": meta.model_dump(mode="json"),
        "sweep_detail": detail.model_dump(mode="json"),
        "summary": summarize(records),
        "runs": run_list(records),
        "run_record": deal.model_dump(mode="json"),
    }


def render(payload: Any) -> str:
    return json.dumps(payload, indent=2, sort_keys=True) + "\n"


def main() -> None:
    FIXTURE_DIR.mkdir(parents=True, exist_ok=True)
    for name, payload in build_fixtures().items():
        (FIXTURE_DIR / f"{name}.json").write_text(render(payload), encoding="utf-8")


if __name__ == "__main__":
    main()
