import logging

from handshake.logging_setup import SecretRedactionFilter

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


def test_malformed_format_does_not_raise_and_redacts_message(capsys, monkeypatch) -> None:
    logger = logging.getLogger("handshake.redaction_probe")
    handler = logging.StreamHandler()
    handler.addFilter(SecretRedactionFilter(ENV))
    logger.addHandler(handler)
    logger.propagate = False
    monkeypatch.setattr(logging, "raiseExceptions", True)
    try:
        logger.warning(f"bad %d {SECRET}", "notint")
    finally:
        logger.removeHandler(handler)

    err = capsys.readouterr().err
    assert "Logging error" in err
    assert SECRET not in err


def test_non_string_messages_are_handled() -> None:
    for message in (RuntimeError(f"boom {SECRET}"), {"k": SECRET}):
        record = _record(message)  # type: ignore[arg-type]

        assert SECRET not in _format(record)


def test_raising_str_does_not_propagate() -> None:
    record = _record(_Unprintable())  # type: ignore[arg-type]

    assert SecretRedactionFilter(ENV).filter(record) is True
