"""Settings, read once from the environment. Anything missing or unsafe stops the start."""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Mapping
from urllib.parse import urlparse

MOCK_HOSTS = {"127.0.0.1", "localhost", "mock-yo"}
SANDBOX_HOSTS = {"sandbox.yo.co.ug"}
PRODUCTION_HOSTS = {"paymentsapi1.yo.co.ug", "paymentsapi2.yo.co.ug"}
REFERENCE_TAGS = {"PrivateTransactionReference", "ExternalReference"}
KEY_ID_RE = re.compile(r"^(sandbox|prod)-[a-z0-9-]{3,40}$")
MIN_SECRET_LEN = 32


class ConfigError(RuntimeError):
    pass


@dataclass(frozen=True)
class Settings:
    gateway_env: str
    yo_mode: str
    yo_api_url: str
    yo_api_username: str
    yo_api_password: str
    yo_payout_reference_tag: str
    yo_account_provider_codes: frozenset[str]
    yo_airtime_reference_tag: str | None
    airtime_enabled: bool
    max_airtime_ugx: int
    collections_enabled: bool
    max_collection_ugx: int
    notify_url_prefixes: tuple[str, ...]
    hmac_key_id: str
    hmac_secret: str
    hmac_secret_previous: str | None
    fingerprint_secret: str
    db_path: str
    payouts_enabled: bool
    max_payout_ugx: int | None
    min_payout_ugx: int
    clock_skew_seconds: int
    rate_payout_per_min: int
    rate_status_per_min: int
    rate_balance_per_min: int
    rate_auth_fail_per_min: int
    yo_connect_timeout: float
    yo_read_timeout: float
    trusted_proxy: bool

    def __repr__(self) -> str:  # never print secrets, even by accident
        return f"Settings(gateway_env={self.gateway_env!r}, yo_mode={self.yo_mode!r})"


def _need(env: Mapping[str, str], name: str) -> str:
    value = (env.get(name) or "").strip()
    if not value:
        raise ConfigError(f"{name} is required")
    return value


def _flag(env: Mapping[str, str], name: str) -> bool:
    return (env.get(name) or "").strip().lower() == "true"


def _int(env: Mapping[str, str], name: str, default: int, low: int, high: int) -> int:
    raw = (env.get(name) or "").strip()
    if not raw:
        return default
    if not raw.isdigit() or not low <= int(raw) <= high:
        raise ConfigError(f"{name} must be a whole number between {low} and {high}")
    return int(raw)


def _secret(env: Mapping[str, str], name: str) -> str:
    value = _need(env, name)
    if len(value) < MIN_SECRET_LEN:
        raise ConfigError(f"{name} must be at least {MIN_SECRET_LEN} characters")
    return value


def load_settings(env: Mapping[str, str]) -> Settings:
    gateway_env = (env.get("GATEWAY_ENV") or "sandbox").strip()
    if gateway_env not in {"sandbox", "production"}:
        raise ConfigError("GATEWAY_ENV must be sandbox or production")
    yo_mode = (env.get("YO_MODE") or "mock").strip()
    if yo_mode not in {"mock", "sandbox", "production"}:
        raise ConfigError("YO_MODE must be mock, sandbox or production")
    if (gateway_env == "production") != (yo_mode == "production"):
        raise ConfigError("GATEWAY_ENV=production and YO_MODE=production must be set together")

    url = _need(env, "YO_API_URL")
    parsed = urlparse(url)
    host = parsed.hostname or ""
    if parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ConfigError("YO_API_URL must be a plain address")
    if yo_mode == "mock":
        if parsed.scheme not in {"http", "https"} or host not in MOCK_HOSTS:
            raise ConfigError("YO_MODE=mock only talks to the local fixture")
    else:
        allowed = SANDBOX_HOSTS if yo_mode == "sandbox" else PRODUCTION_HOSTS
        if parsed.scheme != "https" or host not in allowed:
            raise ConfigError(f"YO_API_URL is not an allowed address for YO_MODE={yo_mode}")

    tag = _need(env, "YO_PAYOUT_REFERENCE_TAG")
    if tag not in REFERENCE_TAGS:
        raise ConfigError("YO_PAYOUT_REFERENCE_TAG must be PrivateTransactionReference or ExternalReference")
    codes = frozenset(c.strip() for c in (env.get("YO_ACCOUNT_PROVIDER_CODES") or "").split(",") if c.strip())
    if any(not re.fullmatch(r"[A-Z0-9_]{2,32}", c) for c in codes):
        raise ConfigError("YO_ACCOUNT_PROVIDER_CODES holds an invalid code")

    airtime_tag = (env.get("YO_AIRTIME_REFERENCE_TAG") or "").strip() or None
    if airtime_tag is not None and airtime_tag not in REFERENCE_TAGS:
        raise ConfigError("YO_AIRTIME_REFERENCE_TAG must be empty, PrivateTransactionReference or ExternalReference")
    prefixes = tuple(p.strip() for p in (env.get("GATEWAY_NOTIFY_URL_PREFIXES") or "").split(",") if p.strip())
    for prefix in prefixes:
        parts = urlparse(prefix)
        if parts.scheme != "https" or not parts.hostname or parts.username or parts.password or not parts.path.startswith("/") or parts.query or parts.fragment or not prefix.isprintable() or " " in prefix:
            raise ConfigError("GATEWAY_NOTIFY_URL_PREFIXES must be https addresses with a path, such as https://example.org/functions/")

    key_id = _need(env, "GATEWAY_HMAC_KEY_ID")
    if not KEY_ID_RE.fullmatch(key_id):
        raise ConfigError("GATEWAY_HMAC_KEY_ID must look like sandbox-<name> or prod-<name>")
    if key_id.startswith("prod-") != (gateway_env == "production"):
        raise ConfigError("Sandbox and production keys must not be mixed")
    secret = _secret(env, "GATEWAY_HMAC_SECRET")
    previous = (env.get("GATEWAY_HMAC_SECRET_PREVIOUS") or "").strip() or None
    if previous is not None and len(previous) < MIN_SECRET_LEN:
        raise ConfigError(f"GATEWAY_HMAC_SECRET_PREVIOUS must be at least {MIN_SECRET_LEN} characters")
    fingerprint_secret = _secret(env, "GATEWAY_FINGERPRINT_SECRET")
    if fingerprint_secret == secret:
        raise ConfigError("GATEWAY_FINGERPRINT_SECRET must differ from GATEWAY_HMAC_SECRET")

    payouts_enabled = _flag(env, "GATEWAY_PAYOUTS_ENABLED")
    raw_max = (env.get("GATEWAY_MAX_PAYOUT_UGX") or "").strip()
    if raw_max and (not raw_max.isdigit() or int(raw_max) < 1):
        raise ConfigError("GATEWAY_MAX_PAYOUT_UGX must be a whole number of shillings")
    if payouts_enabled and not raw_max:
        raise ConfigError("GATEWAY_MAX_PAYOUT_UGX is required when payouts are enabled")

    return Settings(
        gateway_env=gateway_env,
        yo_mode=yo_mode,
        yo_api_url=url,
        yo_api_username=_need(env, "YO_API_USERNAME"),
        yo_api_password=_need(env, "YO_API_PASSWORD"),
        yo_payout_reference_tag=tag,
        yo_account_provider_codes=codes,
        yo_airtime_reference_tag=airtime_tag,
        airtime_enabled=_flag(env, "GATEWAY_AIRTIME_ENABLED"),
        max_airtime_ugx=_int(env, "GATEWAY_MAX_AIRTIME_UGX", 50_000, 1, 10**7),
        collections_enabled=_flag(env, "GATEWAY_COLLECTIONS_ENABLED"),
        max_collection_ugx=_int(env, "GATEWAY_MAX_COLLECTION_UGX", 5_000_000, 1, 10**9),
        notify_url_prefixes=prefixes,
        hmac_key_id=key_id,
        hmac_secret=secret,
        hmac_secret_previous=previous,
        fingerprint_secret=fingerprint_secret,
        db_path=_need(env, "GATEWAY_DB_PATH"),
        payouts_enabled=payouts_enabled,
        max_payout_ugx=int(raw_max) if raw_max else None,
        min_payout_ugx=_int(env, "GATEWAY_MIN_PAYOUT_UGX", 1, 1, 10**9),
        clock_skew_seconds=_int(env, "GATEWAY_CLOCK_SKEW_SECONDS", 120, 30, 600),
        rate_payout_per_min=_int(env, "GATEWAY_RATE_PAYOUT_PER_MIN", 30, 1, 10_000),
        rate_status_per_min=_int(env, "GATEWAY_RATE_STATUS_PER_MIN", 120, 1, 10_000),
        rate_balance_per_min=_int(env, "GATEWAY_RATE_BALANCE_PER_MIN", 12, 1, 10_000),
        rate_auth_fail_per_min=_int(env, "GATEWAY_RATE_AUTH_FAIL_PER_MIN", 20, 1, 10_000),
        yo_connect_timeout=float(_int(env, "YO_CONNECT_TIMEOUT_SECONDS", 10, 1, 60)),
        yo_read_timeout=float(_int(env, "YO_READ_TIMEOUT_SECONDS", 60, 5, 180)),
        trusted_proxy=_flag(env, "GATEWAY_TRUSTED_PROXY"),
    )
