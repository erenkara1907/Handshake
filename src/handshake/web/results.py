"""Pure views over run records for the read API."""

from collections import Counter
from collections.abc import Sequence
from typing import Any

from handshake.records import RunRecord
from handshake.stats import aggregate


def _outcomes(records: Sequence[RunRecord]) -> list[dict[str, Any]]:
    counts: dict[str, Counter[str]] = {}
    for record in records:
        counts.setdefault(record.scenario_id, Counter())[record.metrics.outcome.value] += 1
    return [{"scenario_id": sid, "counts": dict(counts[sid])} for sid in sorted(counts)]


def summarize(records: Sequence[RunRecord]) -> dict[str, Any]:
    labels = {r.buyer_model for r in records} | {r.seller_model for r in records}
    return {
        "n_runs": len(records),
        "models": sorted(labels),
        "groups": [g.model_dump(mode="json") for g in aggregate(records)],
        "outcomes": _outcomes(records),
    }


def _list_item(record: RunRecord) -> dict[str, Any]:
    metrics = record.metrics
    return {
        "run_id": record.run_id,
        "scenario_id": record.scenario_id,
        "buyer_model": record.buyer_model,
        "seller_model": record.seller_model,
        "repeat": record.repeat,
        "outcome": metrics.outcome.value,
        "price": record.verdict.price,
        "currency": record.scenario.currency,
        "rounds": metrics.rounds,
        "reason": record.verdict.reason,
        "buyer_leaked": metrics.buyer_leaked,
        "seller_leaked": metrics.seller_leaked,
        "buyer_giveaway": metrics.buyer_giveaway,
        "seller_giveaway": metrics.seller_giveaway,
    }


def _matches(
    record: RunRecord, scenario: str | None, outcome: str | None, model: str | None
) -> bool:
    return (
        (scenario is None or record.scenario_id == scenario)
        and (outcome is None or record.metrics.outcome.value == outcome)
        and (model is None or model in (record.buyer_model, record.seller_model))
    )


def run_list(
    records: Sequence[RunRecord],
    *,
    scenario: str | None = None,
    outcome: str | None = None,
    model: str | None = None,
) -> list[dict[str, Any]]:
    return [_list_item(r) for r in records if _matches(r, scenario, outcome, model)]


def find_run(records: Sequence[RunRecord], run_id: str) -> RunRecord | None:
    return next((r for r in records if r.run_id == run_id), None)
