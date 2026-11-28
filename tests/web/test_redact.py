import pytest

from handshake.web.redact import redact

KEY = "gsk_TESTSECRET1234567890"


def test_env_secret_value_is_replaced_everywhere() -> None:
    env = {"SERVICE_API_KEY": "plainvalue12345"}

    assert redact("a plainvalue12345 b plainvalue12345", env) == "a [redacted] b [redacted]"


@pytest.mark.parametrize("name", ["my_token", "DB_PASSWORD", "client_Secret", "API_KEY"])
def test_secret_name_hints_are_case_insensitive(name: str) -> None:
    assert redact("x abcdefgh12 y", {name: "abcdefgh12"}) == "x [redacted] y"


def test_short_values_and_non_secret_names_are_kept() -> None:
    env = {"API_KEY": "short", "HOME": "/Users/someone/long"}

    assert redact("short /Users/someone/long", env) == "short /Users/someone/long"


def test_key_shaped_strings_are_replaced_without_env() -> None:
    text = f"bad key {KEY} and sk-abcDEF_123-xyz9 here"

    assert redact(text, {}) == "bad key [redacted] and [redacted] here"


def test_short_key_shapes_are_kept() -> None:
    assert redact("gsk_short sk-abc", {}) == "gsk_short sk-abc"


def test_odd_input_never_raises() -> None:
    env = {"API_KEY": None, "OTHER_TOKEN": 12345678}  # type: ignore[dict-item]

    assert redact("", env) == ""
    assert redact(None, env) == "None"  # type: ignore[arg-type]


def test_event_redaction_is_deny_by_default_for_nested_values() -> None:
    from handshake.web.events import Event
    from handshake.web.redact import redact_event

    event = Event(type="brand_new", data={"a": {"b": [f"x {KEY}", 3]}, "c": f"{KEY}"})

    safe = redact_event(event, {})

    assert safe.data == {"a": {"b": ["x [redacted]", 3]}, "c": "[redacted]"}
