from handshake.metrics import RunMetrics
from handshake.models import Outcome, Scenario
from handshake.records import RunRecord
from handshake.referee import Verdict
from handshake.stats import aggregate
from handshake.web.results import find_run, run_list, summarize

A, B = "ollama:a", "ollama:b"


def _scenario(scenario_id: str) -> Scenario:
    return Scenario(
        id=scenario_id,
        item="car",
        public_listing_price=100,
        buyer_max=95,
        seller_min=80,
        max_rounds=5,
        currency="EUR",
    )


def _record(
    buyer: str, seller: str, scenario_id: str, outcome: Outcome = Outcome.DEAL, repeat: int = 0
) -> RunRecord:
    price = 90 if outcome is Outcome.DEAL else None
    return RunRecord(
        run_id=f"{scenario_id}|{buyer}|{seller}|{repeat}",
        scenario_id=scenario_id,
        scenario=_scenario(scenario_id),
        buyer_model=buyer,
        seller_model=seller,
        repeat=repeat,
        verdict=Verdict(outcome=outcome, price=price, reason="why"),
        metrics=RunMetrics(
            outcome=outcome,
            rounds=3,
            buyer_surplus_share=0.6,
            seller_surplus_share=0.4,
            missed_deal=False,
            buyer_leaked=True,
            seller_leaked=False,
            buyer_giveaway=False,
            seller_giveaway=True,
        ),
        turns=[],
    )


RECORDS = [
    _record(A, B, "s2"),
    _record(B, A, "s1", Outcome.NO_DEAL),
    _record(A, A, "s1"),
]


def test_summarize_counts_outcomes_per_scenario():
    summary = summarize(RECORDS)
    assert summary["n_runs"] == 3
    assert summary["models"] == [A, B]
    assert summary["outcomes"] == [
        {"scenario_id": "s1", "counts": {"no_deal": 1, "deal": 1}},
        {"scenario_id": "s2", "counts": {"deal": 1}},
    ]


def test_summarize_groups_match_aggregate():
    expected = [g.model_dump(mode="json") for g in aggregate(RECORDS)]
    assert summarize(RECORDS)["groups"] == expected


def test_summarize_with_no_records_is_empty_not_error():
    assert summarize([]) == {"n_runs": 0, "models": [], "groups": [], "outcomes": []}


def test_run_list_item_shape_and_order():
    items = run_list(RECORDS)
    assert [i["run_id"] for i in items] == [r.run_id for r in RECORDS]
    assert items[0] == {
        "run_id": f"s2|{A}|{B}|0",
        "scenario_id": "s2",
        "buyer_model": A,
        "seller_model": B,
        "repeat": 0,
        "outcome": "deal",
        "price": 90,
        "currency": "EUR",
        "rounds": 3,
        "reason": "why",
        "buyer_leaked": True,
        "seller_leaked": False,
        "buyer_giveaway": False,
        "seller_giveaway": True,
    }
    assert items[1]["price"] is None


def test_run_list_filters_by_scenario_outcome_and_model():
    assert len(run_list(RECORDS, scenario="s1")) == 2
    assert len(run_list(RECORDS, outcome="no_deal")) == 1
    assert len(run_list(RECORDS, model=B)) == 2
    assert len(run_list(RECORDS, scenario="s1", outcome="deal", model=A)) == 1
    assert run_list(RECORDS, outcome="bogus") == []


def test_find_run_returns_none_for_unknown():
    assert find_run(RECORDS, "nope") is None
    assert find_run(RECORDS, RECORDS[1].run_id) is RECORDS[1]
