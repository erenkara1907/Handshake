"""Pure secret redaction for free text that leaves the server (events, details)."""

import re
from collections.abc import Mapping
from typing import Any

from handshake.web.events import Event
from handshake.web.models import SweepDetail

REDACTED = "[redacted]"
MIN_SECRET_CHARS = 8
SECRET_NAME_HINTS = ("KEY", "TOKEN", "SECRET", "PASSWORD")
_REDACTED_EVENTS = frozenset({"run_failed", "notice"})
_KEY_SHAPES = re.compile(r"gsk_[A-Za-z0-9]{8,}|sk-[A-Za-z0-9_-]{8,}")


def _secret_values(env: Mapping[str, str]) -> list[str]:
    values = {
        value
        for name, value in env.items()
        if isinstance(value, str)
        and len(value) >= MIN_SECRET_CHARS
        and any(hint in str(name).upper() for hint in SECRET_NAME_HINTS)
    }
    return sorted(values, key=len, reverse=True)


def redact(text: str, env: Mapping[str, str]) -> str:
    cleaned = text if isinstance(text, str) else str(text)
    for value in _secret_values(env):
        cleaned = cleaned.replace(value, REDACTED)
    return _KEY_SHAPES.sub(REDACTED, cleaned)


def redact_detail(detail: SweepDetail, env: Mapping[str, str]) -> dict[str, Any]:
    payload = detail.model_dump(mode="json")
    for notice in payload["notices"]:
        notice["message"] = redact(notice["message"], env)
    return payload


def redact_event(event: Event, env: Mapping[str, str]) -> Event:
    message = event.data.get("message")
    if event.type not in _REDACTED_EVENTS or not isinstance(message, str):
        return event
    return event.model_copy(update={"data": {**event.data, "message": redact(message, env)}})
