"""Keeps phone numbers and secrets out of logs, stored records and replies."""
from __future__ import annotations

import json
import logging
import re
from typing import Any

_DIGIT_RUN = re.compile(r"\d{9,}")
_BLOCKED_KEYS = {"password", "secret", "signature", "authorization", "apipassword", "apiusername", "msisdn", "account", "phone"}
_log = logging.getLogger("yeda.gateway.audit")


def mask_msisdn(msisdn: str) -> str:
    digits = re.sub(r"\D", "", msisdn)
    if len(digits) < 9:
        return "*" * len(digits)
    return digits[:5] + "*" * (len(digits) - 7) + digits[-2:]


def scrub_text(text: str | None, limit: int = 200) -> str | None:
    """Provider messages can quote the phone number; mask any long digit run."""
    if text is None:
        return None
    return _DIGIT_RUN.sub(lambda m: mask_msisdn(m.group()), text)[:limit]


def redact(fields: dict[str, Any]) -> dict[str, Any]:
    clean: dict[str, Any] = {}
    for key, value in fields.items():
        if key.lower() in _BLOCKED_KEYS:
            continue
        clean[key] = scrub_text(value) if isinstance(value, str) else value
    return clean


def audit(event: str, **fields: Any) -> None:
    _log.info(json.dumps({"event": event, **redact(fields)}, sort_keys=True, default=str))
