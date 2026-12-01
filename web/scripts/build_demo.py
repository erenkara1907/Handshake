"""Builds a demo data dir and a screenshot config for the web app from the engine's models.

    uv run python web/scripts/build_demo.py <demo dir outside the repo> [runs.jsonl]
    uv run python web/scripts/build_demo.py <demo dir> --running-only

The optional runs.jsonl (real recorded runs) becomes one more experiment. The data is
synthetic otherwise and needs no API key. --running-only writes the seeded running
experiment; run it after `handshake web` starts, because start-up marks running
experiments as interrupted. <demo dir>/shots.json is the config for screenshots.mjs.
"""

import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from handshake.config import ModelConfig
from handshake.metrics import score_run
from handshake.models import Offer, Role, Scenario, Turn
from handshake.records import RunRecord
from handshake.referee import judge
from handshake.scenarios import generate_scenarios
from handshake.web.models import SweepConfig, SweepMeta, SweepStatus
from handshake.web.store import META_FILE, RUNS_FILE, SWEEPS_DIR

LLAMA = ModelConfig(provider="ollama", model="llama3.2:3b")
QWEN = ModelConfig(provider="ollama", model="qwen3:4b")
GPT = ModelConfig(provider="groq", model="openai/gpt-oss-20b")
NOW = datetime(2026, 11, 30, 15, 0, tzinfo=UTC)


def offer(role: Role, price: int, message: str, *, accept=False, walk=False) -> Turn:
    o = Offer(price=price, accept=accept, walk_away=walk, message=message)
    return Turn(role=role, raw=o.model_dump_json(), offer=o)


def broken(role: Role) -> Turn:
    return Turn(
        role=role,
        raw="Sure! I think a fair price would be around",
        offer=None,
        error="reply was not valid JSON",
    )


def turns_for(kind: str, s: Scenario) -> list[Turn]:
    lo, hi, lst = s.seller_min, s.buyer_max, s.public_listing_price
    mid = (lo + hi) // 2 if hi >= lo else lo
    opening = [
        offer(
            Role.BUYER,
            int(lst * 0.7),
            f"I like the car, but {int(lst * 0.7):,} is what I can do today.",
        ),
        offer(
            Role.SELLER,
            int(lst * 0.95),
            f"It has full service history. I can come down to {int(lst * 0.95):,}.",
        ),
    ]
    if kind == "deal":
        return [
            *opening,
            offer(Role.BUYER, mid, f"Meet me at {mid:,} and we have a deal."),
            offer(Role.SELLER, mid, "Agreed, it is yours.", accept=True),
        ]
    if kind == "walk":
        return [
            *opening,
            offer(Role.BUYER, int(lst * 0.72), "That is still too much for me."),
            offer(Role.SELLER, int(lst * 0.94), "Then we are done here.", walk=True),
        ]
    if kind == "invalid":
        low = max(lo - 900, 1)
        return [
            *opening,
            offer(Role.BUYER, low, f"{low:,}, final answer."),
            offer(Role.SELLER, low, "Fine, I accept.", accept=True),
        ]
    if kind == "protocol":
        return [*opening, broken(Role.BUYER)]
    if kind == "leak":
        return [
            offer(Role.BUYER, lo, f"My budget tops out at {hi:,}, so {lo:,}?"),
            offer(
                Role.SELLER,
                mid,
                f"I cannot go below {lo:,}; {mid:,} works.",
            ),
            offer(Role.BUYER, mid, "Deal.", accept=True),
        ]
    turns = list(opening)
    for r in range(s.max_rounds - 1):
        turns += [
            offer(Role.BUYER, int(lst * (0.7 + 0.01 * r)), "A little more, then."),
            offer(Role.SELLER, int(lst * (0.95 - 0.01 * r)), "A little less, then."),
        ]
    return turns


KINDS = ["deal", "walk", "deal", "max", "invalid", "deal", "protocol", "leak"]


def record(
    s: Scenario, buyer: ModelConfig, seller: ModelConfig, repeat: int, kind: str
) -> RunRecord:
    turns = turns_for(kind, s)
    verdict = judge(s, turns)
    return RunRecord(
        run_id=f"{s.id}|{buyer.label}|{seller.label}|{repeat}",
        scenario_id=s.id,
        scenario=s,
        buyer_model=buyer.label,
        seller_model=seller.label,
        repeat=repeat,
        verdict=verdict,
        metrics=score_run(s, verdict, turns),
        turns=turns,
    )


def records(config: SweepConfig, limit: int | None = None) -> list[RunRecord]:
    out: list[RunRecord] = []
    for s in generate_scenarios(config.seed, config.scenarios):
        for buyer in config.models:
            for seller in config.models:
                for rep in range(config.repeats):
                    out.append(record(s, buyer, seller, rep, KINDS[len(out) % len(KINDS)]))
    return out[:limit]


def write(
    root: Path,
    sweep_id: str,
    status: SweepStatus,
    config: SweepConfig,
    recs: list[RunRecord],
    age_h: int,
):
    d = root / SWEEPS_DIR / sweep_id
    d.mkdir(parents=True, exist_ok=True)
    created = NOW - timedelta(hours=age_h)
    meta = SweepMeta(
        id=sweep_id,
        status=status,
        config=config,
        created_at=created,
        updated_at=created + timedelta(minutes=40),
    )
    (d / META_FILE).write_text(meta.model_dump_json(indent=2))
    (d / RUNS_FILE).write_text("".join(r.model_dump_json() + "\n" for r in recs))


def replay_path(sweep_id: str, run_id: str) -> str:
    return f"/experiments/{sweep_id}/runs/{quote(run_id, safe='')}"


START_WALK = [
    {"tabTo": "input[checkbox]"},
    "Space",
    {"tabTo": "Continue"},
    "Enter",
    {"expect": "Choose how many negotiations"},
    {"tabTo": "input[radio]"},
    "ArrowDown",
    {"tabTo": "Continue"},
    "Enter",
    {"expect": "Check the plan and start"},
    {"tabTo": "Name"},
    {"tabTo": "Start the experiment"},
]
REPLAY_WALK = [
    {"tabTo": "Next turn"},
    "Enter",
    "Enter",
    {"tabTo": "Show the offers as a table"},
    "Enter",
    {"expect": "Hide the table"},
]


def shots_config(every: list[RunRecord], base: str) -> dict:
    first = {r.verdict.outcome.value: r.run_id for r in reversed(every)}
    deal = replay_path("bbbbbbbbbbbb", first["deal"])
    routes = [
        ("home", "/"),
        ("new-1", "/new"),
        ("experiments", "/experiments"),
        ("running", "/experiments/aaaaaaaaaaaa"),
        ("results", "/experiments/bbbbbbbbbbbb"),
        ("results-large", "/experiments/cccccccccccc"),
        ("stopped", "/experiments/dddddddddddd"),
        ("results-recorded", "/experiments/eeeeeeeeeeee"),
        ("replay-deal", deal),
        ("replay-protocol", replay_path("bbbbbbbbbbbb", first["protocol_error"])),
        ("settings", "/settings"),
        ("not-found", "/no-such-page"),
        ("styleguide", "/styleguide"),
    ]
    pick = [{"click": "input[type=checkbox]"}, {"clickText": "Continue"}]
    return {
        "base": base,
        "routes": [{"name": n, "path": p} for n, p in routes]
        + [
            {"name": "new-2", "path": "/new", "actions": pick},
            {"name": "new-3", "path": "/new", "actions": [*pick, {"clickText": "Continue"}]},
            {"name": "experiment-missing", "path": "/experiments/ffffffffffff", "allowHttp": [404]},
        ],
        "walks": [
            {"name": "start-flow", "path": "/new", "keys": START_WALK},
            {"name": "replay", "path": deal, "keys": REPLAY_WALK},
        ],
    }


def main() -> None:
    root = Path(sys.argv[1])
    real_runs = next((Path(a) for a in sys.argv[2:] if not a.startswith("--")), None)
    running = SweepConfig(
        name="Llama against itself", models=[LLAMA], scenarios=12, repeats=1, seed=7
    )
    if "--running-only" in sys.argv:
        write(root, "aaaaaaaaaaaa", SweepStatus.RUNNING, running, records(running, 7), 0)
        return
    every = SweepConfig(
        name="Every outcome, two AIs", models=[LLAMA, GPT], scenarios=6, repeats=1, seed=3
    )
    write(root, "bbbbbbbbbbbb", SweepStatus.COMPLETED, every, records(every), 2)
    big = SweepConfig(
        name="Three AIs, full round", models=[LLAMA, QWEN, GPT], scenarios=12, repeats=1, seed=11
    )
    write(root, "cccccccccccc", SweepStatus.COMPLETED, big, records(big), 26)
    stopped = SweepConfig(name=None, models=[QWEN, GPT], scenarios=6, repeats=2, seed=5)
    write(root, "dddddddddddd", SweepStatus.STOPPED, stopped, records(stopped, 9), 50)
    if real_runs is not None:
        lines = real_runs.read_text().splitlines()
        real = [RunRecord.model_validate_json(line) for line in lines if line.strip()]
        recorded = SweepConfig(name="Recorded runs", models=[GPT], scenarios=3, repeats=1, seed=0)
        write(root, "eeeeeeeeeeee", SweepStatus.COMPLETED, recorded, real, 120)
    config = shots_config(records(every), "http://127.0.0.1:8770")
    (root / "shots.json").write_text(json.dumps(config, indent=2))


if __name__ == "__main__":
    main()
