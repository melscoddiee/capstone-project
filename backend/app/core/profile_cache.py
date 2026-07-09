"""In-process read-through cache for authenticated user profiles.

Lives in its own dependency-free module so both the auth layer (app.api.auth)
and the service layer can use it without creating a circular import.

The cache is keyed by user id and holds the enriched profile returned by the
auth dependency. Freshness strategy:
  - a short TTL as a self-healing backstop, and
  - explicit invalidation from write paths that change auth-relevant fields
    (approval status / role), so those changes surface immediately instead of
    after the TTL.

Note: this is a per-process in-memory cache. With multiple workers each process
keeps its own copy; that only lowers the hit rate, it never serves cross-user or
incorrect data. TTL bounds staleness for any change that skips invalidation.
"""

import time

_PROFILE_CACHE: dict[str, dict] = {}

# Kept short on purpose: this is the hot-path auth cache, so staleness for any
# change that is not explicitly invalidated is bounded to a few seconds.
PROFILE_CACHE_TTL_SECONDS = 20


def read_cached_profile(user_id: str):
    cached = _PROFILE_CACHE.get(user_id)
    if not cached:
        return None

    if cached["cached_until"] <= time.time():
        _PROFILE_CACHE.pop(user_id, None)
        return None

    return cached["profile"]


def cache_profile(user_id: str, profile: dict) -> None:
    _PROFILE_CACHE[user_id] = {
        "profile": profile,
        "cached_until": time.time() + PROFILE_CACHE_TTL_SECONDS,
    }


def invalidate_profile_cache(user_id: str) -> None:
    """Drop any cached profile for this user so the next lookup re-reads the DB.

    Call this right after updating auth-relevant profile fields (status/role) so
    cached reads do not serve stale data (e.g. keep showing 'pending' after the
    account was approved).
    """
    if user_id:
        _PROFILE_CACHE.pop(user_id, None)
