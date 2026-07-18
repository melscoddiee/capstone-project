import os

import httpx
from supabase import Client, create_client


class _RetryGoawayTransport(httpx.BaseTransport):
    """Retry a request that died because its HTTP/2 connection was closed.

    Supabase sits behind Cloudflare, which sends an HTTP/2 GOAWAY once a
    connection has served enough streams. httpx multiplexes every PostgREST
    call over one connection, so a request-heavy page (the ops dashboard fires
    four or five at once) eventually has one request riding the connection as
    it closes, and httpx raises RemoteProtocolError.

    GOAWAY reports the last stream the server actually processed, so anything
    after it is guaranteed untouched and safe to resend. We only retry when the
    body was already materialised, since a streaming body cannot be replayed.
    """

    def __init__(self, inner: httpx.BaseTransport, attempts: int = 3) -> None:
        self._inner = inner
        self._attempts = attempts

    def handle_request(self, request: httpx.Request) -> httpx.Response:
        replayable = hasattr(request, "_content")
        for attempt in range(self._attempts):
            try:
                return self._inner.handle_request(request)
            except httpx.RemoteProtocolError:
                if not replayable or attempt == self._attempts - 1:
                    raise
        raise AssertionError("unreachable")

    def close(self) -> None:
        self._inner.close()


def _wrap_transport(session: httpx.Client) -> None:
    if isinstance(session._transport, _RetryGoawayTransport):
        return
    session._transport = _RetryGoawayTransport(session._transport)


def _require_env(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


SUPABASE_URL = _require_env("SUPABASE_URL")
SUPABASE_SERVICE_ROLE_KEY = (
    os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    or os.getenv("SUPABASE_KEY")
)

if not SUPABASE_SERVICE_ROLE_KEY:
    raise RuntimeError("Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY or SUPABASE_KEY")

supabase_admin: Client = create_client(
    SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY,
)

# The clients build their own httpx sessions, so wrap them after the fact.
for _client in (
    getattr(supabase_admin, "postgrest", None),
    getattr(supabase_admin, "storage", None),
):
    _session = getattr(_client, "session", None)
    if isinstance(_session, httpx.Client):
        _wrap_transport(_session)
