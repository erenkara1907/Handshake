"""The leaderboard JSON written by `handshake report --json-out`."""

import json
from collections.abc import Sequence

from handshake.records import RunRecord
from handshake.stats import aggregate

JSON_INDENT = 2


def summary_json(records: Sequence[RunRecord]) -> str:
    """Per-group stats and the scenario ids, as indented JSON ending in a newline."""
    payload = {
        "groups": [group.model_dump(mode="json") for group in aggregate(records)],
        "scenarios": sorted({record.scenario_id for record in records}),
    }
    return json.dumps(payload, indent=JSON_INDENT) + "\n"
