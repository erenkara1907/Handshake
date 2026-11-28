"""Pure secret redaction for free text that leaves the server (events, details)."""

import re
from collections.abc import Mapping
from typing import Any

from handshake.web.events import Event
from handshake.web.models import SweepDetail

REDACTED = "[redacted]"
MIN_SECRET_CHARS = 8
SECRET_NAME_HINTS = ("KEY", "TOKEN", "SECRET", "PASSWORD")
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


def _redact_value(value: Any, env: Mapping[str, str]) -> Any:
    if isinstance(value, str):
        return redact(value, env)
    if isinstance(value, dict):
        return {key: _redact_value(item, env) for key, item in value.items()}
    if isinstance(value, list):
        return [_redact_value(item, env) for item in value]
    return value


def redact_detail(detail: SweepDetail, env: Mapping[str, str]) -> dict[str, Any]:
    return _redact_value(detail.model_dump(mode="json"), env)


def redact_event(event: Event, env: Mapping[str, str]) -> Event:
    return event.model_copy(update={"data": _redact_value(event.data, env)})
