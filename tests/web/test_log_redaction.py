import logging

import pytest

from handshake.logging_setup import SecretRedactionFilter, configure_logging

SECRET = "gsk_TESTSECRET1234567890"
ENV = {"GROQ_API_KEY": SECRET}


def _format(record: logging.LogRecord) -> str:
    assert SecretRedactionFilter(ENV).filter(record) is True
    return logging.Formatter("%(message)s").format(record)


def _record(msg: str, args: tuple = (), exc_info=None) -> logging.LogRecord:
    return logging.LogRecord("x", logging.ERROR, __file__, 1, msg, args, exc_info)


def test_message_and_args_are_redacted() -> None:
    record = _record("call failed with %s", (SECRET,))

    assert _format(record) == "call failed with [redacted]"


def test_traceback_text_is_redacted() -> None:
    try:
        raise RuntimeError(f"boom {SECRET}")
    except RuntimeError:
        import sys

        record = _record("failed", exc_info=sys.exc_info())

    output = _format(record)

    assert SECRET not in output
    assert "RuntimeError: boom [redacted]" in output
    assert record.exc_info is not None


def test_record_without_secret_is_unchanged() -> None:
    assert _format(_record("plain %d", (3,))) == "plain 3"


class _Unprintable:
    def __str__(self) -> str:
        raise RuntimeError("no str")


def test_non_string_messages_are_handled() -> None:
    for message in (RuntimeError(f"boom {SECRET}"), {"k": SECRET}):
        record = _record(message)  # type: ignore[arg-type]

        assert SECRET not in _format(record)


def test_raising_str_does_not_propagate() -> None:
    record = _record(_Unprintable())  # type: ignore[arg-type]

    assert SecretRedactionFilter(ENV).filter(record) is True


class _Leaky:
    def __repr__(self) -> str:
        return f"Leaky({SECRET})"


class _NoRepr:
    def __repr__(self) -> str:
        raise RuntimeError("no repr")

    __str__ = __repr__


def _logged(capfd, monkeypatch, log) -> str:
    root = logging.getLogger()
    monkeypatch.setattr(root, "handlers", [])
    monkeypatch.setattr(root, "level", logging.WARNING)
    monkeypatch.setattr(logging, "raiseExceptions", True)
    configure_logging(ENV)
    log(logging.getLogger("handshake.redaction_probe"))
    return capfd.readouterr().err


def _boom() -> None:
    try:
        raise RuntimeError(f"tb {SECRET}")
    except RuntimeError:
        logging.getLogger("handshake.redaction_probe").warning("bad %d", "x", exc_info=True)


PROBES = [
    lambda lg: lg.warning("bad %d", RuntimeError("boom " + SECRET)),
    lambda lg: lg.warning("bad %d %s", _Leaky(), _Leaky()),
    lambda lg: lg.warning("bad %d", {"k": SECRET}),
    lambda lg: _boom(),
    lambda lg: lg.warning("bad %d", "x", "y", SECRET, 3, None),
    lambda lg: lg.warning("bad %(a)d", {"a": SECRET, SECRET: 1}),
    lambda lg: lg.warning("bad %d", _NoRepr()),
]


@pytest.mark.parametrize("probe", PROBES)
def test_fallback_collapses_record_without_leak_or_logging_error(capfd, monkeypatch, probe) -> None:
    err = _logged(capfd, monkeypatch, probe)

    assert SECRET not in err
    assert "Logging error" not in err
    assert "[redacted]" in err or "<unprintable>" in err


def test_raising_redact_falls_through_to_withheld_record(capfd, monkeypatch) -> None:
    def broken(_text: str, _env: object) -> str:
        raise RuntimeError("redact down")

    import handshake.web.redact as redact_module

    monkeypatch.setattr(redact_module, "redact", broken)
    err = _logged(capfd, monkeypatch, lambda lg: lg.warning(f"bad %d {SECRET}", "x"))

    assert "[log message withheld]" in err
    assert SECRET not in err
    assert "Logging error" not in err
