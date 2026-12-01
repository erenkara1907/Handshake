"""Quiet the expected provider rate-limit noise; keep every real error and our own notices."""

import logging
import sys
import warnings
from collections.abc import Iterator, Mapping

ADK_EXPERIMENTAL = r".*\[EXPERIMENTAL\].*"
OWN_LOGGER_PREFIX = "handshake"
RATE_LIMIT_STATUS = 429
RATE_LIMIT_MARKERS = ("RateLimitError", "Rate limit reached", "rate_limit_exceeded")
MAX_CHAIN_DEPTH = 10
UNPRINTABLE = "<unprintable>"
WITHHELD_MESSAGE = "[log message withheld]"


def _exception_chain(error: BaseException | None) -> Iterator[BaseException]:
    seen = 0
    while error is not None and seen < MAX_CHAIN_DEPTH:
        yield error
        error = error.__cause__ or error.__context__
        seen += 1


def _is_rate_limit(error: BaseException) -> bool:
    text = str(error)
    return getattr(error, "status_code", None) == RATE_LIMIT_STATUS or any(
        marker in text or marker in type(error).__name__ for marker in RATE_LIMIT_MARKERS
    )


class RateLimitNoiseFilter(logging.Filter):
    """Drops third-party records about 429s (ADK and litellm log each retried attempt as an
    error with a traceback). Our own records always pass, and so does every other error."""

    def filter(self, record: logging.LogRecord) -> bool:
        if record.name.startswith(OWN_LOGGER_PREFIX):
            return True
        if any(marker in record.getMessage() for marker in RATE_LIMIT_MARKERS):
            return False
        error = record.exc_info[1] if record.exc_info else None
        return not any(_is_rate_limit(link) for link in _exception_chain(error))


class SecretRedactionFilter(logging.Filter):
    """Redacts API keys from the message and the traceback text before any handler formats them."""

    def __init__(self, env: Mapping[str, str]) -> None:
        super().__init__()
        # Lazy: the pure engine must not import the web package at module load.
        from handshake.web.redact import redact

        self._redact = redact
        self._env = env
        self._formatter = logging.Formatter()

    def filter(self, record: logging.LogRecord) -> bool:
        # Must never raise: Handler.handle does not guard filters with handleError.
        try:
            self._scrub(record)
        except Exception:  # noqa: BLE001 - logging must not crash its caller
            self._scrub_fallback(record)
        return True

    def _scrub(self, record: logging.LogRecord) -> None:
        message = self._redact(record.getMessage(), self._env)
        trace = None
        if record.exc_info and record.exc_info[0] is not None:
            raw = record.exc_text or self._formatter.formatException(record.exc_info)
            trace = self._redact(raw, self._env)
        record.msg, record.args = message, None
        if trace is not None:
            record.exc_text = trace

    def _scrub_fallback(self, record: logging.LogRecord) -> None:
        # Collapse into one redacted message so the handler can never fail on it
        # (handleError would print the raw msg/args, and chained tracebacks, to stderr).
        try:
            message = self._collapsed_message(record)
            trace = self._safe_trace(record)
        except Exception:  # noqa: BLE001 - last resort below
            message, trace = WITHHELD_MESSAGE, None
        record.msg, record.args = message, None
        record.exc_text = trace
        if trace is None:
            record.exc_info = None

    def _collapsed_message(self, record: logging.LogRecord) -> str:
        message = self._render(record.msg)
        args = record.args
        if args is None or args == ():
            return message
        if isinstance(args, tuple):
            items = [self._render(arg) for arg in args]
        elif isinstance(args, Mapping):
            items = [f"{self._render(k)}={self._render(v)}" for k, v in args.items()]
        else:
            items = [self._render(args)]
        return f"{message} [args: {', '.join(items)}]"

    def _render(self, value: object) -> str:
        try:
            text = value if isinstance(value, str) else repr(value)
        except Exception:  # noqa: BLE001 - user objects may raise anywhere
            return UNPRINTABLE
        return self._redact(text, self._env)

    def _safe_trace(self, record: logging.LogRecord) -> str | None:
        if not (record.exc_info and record.exc_info[0] is not None):
            return None
        try:
            raw = record.exc_text or self._formatter.formatException(record.exc_info)
            return self._redact(raw, self._env)
        except Exception:  # noqa: BLE001 - drop the traceback rather than risk a leak
            return None


class _StderrHandler(logging.Handler):
    """Writes to whatever sys.stderr is at emit time (stays valid under test runners)."""

    def emit(self, record: logging.LogRecord) -> None:
        try:
            sys.stderr.write(self.format(record) + "\n")
        except Exception:
            self.handleError(record)


def configure_logging(redaction_env: Mapping[str, str] | None = None) -> None:
    # ADK flags its A2A client as experimental on every import/use; it is not actionable here.
    warnings.filterwarnings("ignore", message=ADK_EXPERIMENTAL, category=UserWarning)
    root = logging.getLogger()
    if any(isinstance(handler, _StderrHandler) for handler in root.handlers):
        return
    handler = _StderrHandler()
    handler.setFormatter(logging.Formatter("%(message)s"))
    handler.addFilter(RateLimitNoiseFilter())
    if redaction_env is not None:
        handler.addFilter(SecretRedactionFilter(redaction_env))
    root.addHandler(handler)
    root.setLevel(logging.WARNING)
    _silence_litellm_banner()


def _silence_litellm_banner() -> None:
    try:
        import litellm
    except ImportError:  # litellm is a declared dependency; tolerate odd installs
        return
    litellm.suppress_debug_info = True
