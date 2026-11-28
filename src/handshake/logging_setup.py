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
        # Keep the original args so the handler's own format-error handling applies.
        try:
            record.msg = self._redact(str(record.msg), self._env)
            if isinstance(record.args, tuple):
                record.args = tuple(
                    self._redact(a, self._env) if isinstance(a, str) else a for a in record.args
                )
        except Exception:  # noqa: BLE001 - last resort: leave the record untouched
            return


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
