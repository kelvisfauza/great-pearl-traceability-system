"""Signed-request check: HMAC-SHA256 over method, path, time, nonce and body hash."""
from __future__ import annotations

import hashlib
import hmac
import re
from typing import Mapping

from .config import Settings
from .store import Store

_NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{16,64}$")
_SIG_RE = re.compile(r"^[0-9a-f]{64}$")
_TS_RE = re.compile(r"^[0-9]{10}$")
_DUMMY_SECRET = "0" * 64


class AuthError(Exception):
    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def canonical_string(method: str, path: str, timestamp: str, nonce: str, body: bytes) -> bytes:
    return "\n".join(["v1", method.upper(), path, timestamp, nonce, hashlib.sha256(body).hexdigest()]).encode()


def sign(secret: str, method: str, path: str, timestamp: str, nonce: str, body: bytes) -> str:
    return hmac.new(secret.encode(), canonical_string(method, path, timestamp, nonce, body), hashlib.sha256).hexdigest()


def verify(headers: Mapping[str, str], method: str, path: str, body: bytes, settings: Settings, store: Store, now: float) -> str:
    key_id = headers.get("x-yeda-key-id", "")
    timestamp = headers.get("x-yeda-timestamp", "")
    nonce = headers.get("x-yeda-nonce", "")
    signature = headers.get("x-yeda-signature", "")
    if not (key_id and _TS_RE.fullmatch(timestamp) and _NONCE_RE.fullmatch(nonce) and _SIG_RE.fullmatch(signature)):
        raise AuthError("malformed_headers")

    known = hmac.compare_digest(key_id.encode(), settings.hmac_key_id.encode())
    secrets = [settings.hmac_secret, settings.hmac_secret_previous or _DUMMY_SECRET] if known else [_DUMMY_SECRET, _DUMMY_SECRET]
    matched = False
    for secret in secrets:  # always two comparisons, whether or not the key is known
        expected = sign(secret, method, path, timestamp, nonce, body)
        matched = hmac.compare_digest(expected.encode(), signature.encode()) or matched
    if not (known and matched):
        raise AuthError("bad_signature")

    if abs(now - int(timestamp)) > settings.clock_skew_seconds:
        raise AuthError("stale_timestamp")
    if not store.use_nonce(settings.hmac_key_id, nonce, now + 2 * settings.clock_skew_seconds + 60):
        raise AuthError("replayed_nonce")
    return settings.hmac_key_id
