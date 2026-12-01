import json
from pathlib import Path

from typer.testing import CliRunner

from handshake.cli import app
from handshake.metrics import RunMetrics
from handshake.models import Outcome, Scenario
from handshake.records import RunRecord, append_record
from handshake.referee import Verdict
from handshake.summary import summary_json

runner = CliRunner()

SCENARIO = Scenario(
    id="s",
    item="car",
    public_listing_price=100,
    buyer_max=95,
    seller_min=80,
    max_rounds=5,
    currency="EUR",
)


def _record(scenario_id: str) -> RunRecord:
    return RunRecord(
        run_id=f"{scenario_id}|a|b|0",
        scenario_id=scenario_id,
        scenario=SCENARIO,
        buyer_model="a",
        seller_model="b",
        repeat=0,
        verdict=Verdict(outcome=Outcome.DEAL, price=90, reason="r"),
        metrics=RunMetrics(
            outcome=Outcome.DEAL,
            rounds=1,
            buyer_surplus_share=0.6,
            seller_surplus_share=0.4,
            missed_deal=False,
            buyer_leaked=False,
            seller_leaked=False,
            buyer_giveaway=False,
            seller_giveaway=False,
        ),
        turns=[],
    )


def test_summary_json_has_groups_and_sorted_scenarios() -> None:
    data = json.loads(summary_json([_record("s2"), _record("s1")]))

    assert set(data) == {"groups", "scenarios"}
    assert data["scenarios"] == ["s1", "s2"]
    assert {group["model"] for group in data["groups"]} == {"a", "b"}


def test_summary_json_is_indented_and_newline_terminated() -> None:
    text = summary_json([_record("s1")])

    assert text.endswith("}\n")
    assert text.startswith('{\n  "groups"')


def test_report_json_out_matches_summary_json(tmp_path: Path) -> None:
    runs = tmp_path / "runs.jsonl"
    records = [_record("s1"), _record("s2")]
    for record in records:
        append_record(runs, record)
    out = tmp_path / "report.json"

    result = runner.invoke(app, ["report", str(runs), "--json-out", str(out)])

    assert result.exit_code == 0
    assert out.read_text() == summary_json(records)
