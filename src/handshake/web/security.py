"""Guard for the local web server: host, origin, client header and content type.

The server has no login and can spend the owner's API quota, so state-changing
requests are only accepted from its own pages. Implemented as pure ASGI so a
rejected request is answered before the body is read or any route runs.
"""

from fastapi import FastAPI
from starlette.datastructures import Headers
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

CLIENT_HEADER = "X-Handshake-Client"
CLIENT_HEADER_VALUE = "web"
ALLOWED_HOSTS = ["127.0.0.1", "localhost"]

_GUARDED_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})
_JSON_MEDIA_TYPE = "application/json"
_STATUS_FORBIDDEN = 403
_STATUS_UNSUPPORTED_MEDIA_TYPE = 415
_ORIGIN_DENIED = "origin not allowed"
_CLIENT_HEADER_DENIED = "missing client header"
_CONTENT_TYPE_DENIED = "content type must be application/json"


def _has_body(headers: Headers) -> bool:
    if "transfer-encoding" in headers:
        return True
    length = headers.get("content-length")
    if length is None:
        return False
    return not length.isdigit() or int(length) > 0


def _is_json(headers: Headers) -> bool:
    media_type = headers.get("content-type", "").split(";", 1)[0].strip().lower()
    return media_type == _JSON_MEDIA_TYPE


def _rejection(headers: Headers, allowed_origins: frozenset[str]) -> JSONResponse | None:
    origins = headers.getlist("origin")
    if len(origins) != 1 or origins[0] not in allowed_origins:
        return JSONResponse({"detail": _ORIGIN_DENIED}, status_code=_STATUS_FORBIDDEN)
    if headers.get(CLIENT_HEADER) != CLIENT_HEADER_VALUE:
        return JSONResponse({"detail": _CLIENT_HEADER_DENIED}, status_code=_STATUS_FORBIDDEN)
    if _has_body(headers) and not _is_json(headers):
        return JSONResponse(
            {"detail": _CONTENT_TYPE_DENIED}, status_code=_STATUS_UNSUPPORTED_MEDIA_TYPE
        )
    return None


class _OriginGuard:
    def __init__(self, app: ASGIApp, allowed_origins: frozenset[str]) -> None:
        self._app = app
        self._allowed_origins = allowed_origins

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope["method"] not in _GUARDED_METHODS:
            await self._app(scope, receive, send)
            return
        response = _rejection(Headers(scope=scope), self._allowed_origins)
        if response is None:
            await self._app(scope, receive, send)
            return
        await response(scope, receive, send)


def install_security(app: FastAPI, *, port: int, dev_origin: str | None = None) -> None:
    origins = {f"http://127.0.0.1:{port}", f"http://localhost:{port}"}
    if dev_origin:  # None and "" both mean no dev origin; "" must never allow an empty Origin
        origins.add(dev_origin)
    app.add_middleware(_OriginGuard, allowed_origins=frozenset(origins))
    # Added last so it is outermost: the Host check runs before the origin guard.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)
