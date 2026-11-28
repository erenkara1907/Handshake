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
