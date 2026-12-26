"""Synthetic test setup: an in-process stand-in for Yo, a temporary database, made-up numbers."""
from __future__ import annotations

import json
import uuid
from dataclasses import dataclass, field
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app import auth
from app.config import Settings, load_settings
from app.main import create_app
from fixtures.mock_yo import MockYo

HMAC_SECRET = "test-hmac-secret-not-a-real-credential-0001"
PREVIOUS_SECRET = "test-previous-secret-not-a-real-credential-01"
YO_PASSWORD = "mock-yo-password-not-real"
PHONE = "25677000"  # synthetic numbers: 25677000 + four scenario digits


def base_env(tmp_path, **over: str) -> dict[str, str]:
    env = {
        "GATEWAY_ENV": "sandbox",
        "YO_MODE": "mock",
        "YO_API_URL": "http://127.0.0.1:9099/ybs/task.php",
        "YO_API_USERNAME": "mock-yo-username",
        "YO_API_PASSWORD": YO_PASSWORD,
        "YO_PAYOUT_REFERENCE_TAG": "PrivateTransactionReference",
        "YO_ACCOUNT_PROVIDER_CODES": "MTN,AIRTEL",
        "GATEWAY_HMAC_KEY_ID": "sandbox-tests",
        "GATEWAY_HMAC_SECRET": HMAC_SECRET,
        "GATEWAY_HMAC_SECRET_PREVIOUS": PREVIOUS_SECRET,
        "GATEWAY_FINGERPRINT_SECRET": "test-fingerprint-secret-not-a-real-credential",
        "GATEWAY_DB_PATH": str(tmp_path / "gateway.db"),
        "GATEWAY_PAYOUTS_ENABLED": "true",
        "GATEWAY_MAX_PAYOUT_UGX": "1000000",
    }
    env.update(over)
    return env


@dataclass
class Clock:
    now: float = 1_800_000_000.0

    def __call__(self) -> float:
        return self.now


@dataclass
class Gateway:
    settings: Settings
    mock: MockYo
    clock: Clock
    client: TestClient = field(init=False)

    def __post_init__(self) -> None:
        self.start()

    def start(self) -> None:
        """Also used to imitate a restart on the same database."""
        self.app = create_app(self.settings, self.mock.transport(), self.clock)
        self.store = self.app.state.store
        self.client = TestClient(self.app, raise_server_exceptions=False)

    def headers(self, method: str, path: str, body: bytes, secret: str = HMAC_SECRET, key_id: str = "sandbox-tests", ts: int | None = None, nonce: str | None = None) -> dict[str, str]:
        ts_text = str(int(self.clock.now) if ts is None else ts)
        nonce = nonce or uuid.uuid4().hex
        return {
            "X-YEDA-Key-Id": key_id,
            "X-YEDA-Timestamp": ts_text,
            "X-YEDA-Nonce": nonce,
            "X-YEDA-Signature": auth.sign(secret, method, path, ts_text, nonce, body),
            "Content-Type": "application/json",
        }

    def post(self, path: str, payload: Any, **sign: Any):
        body = json.dumps(payload).encode()
        return self.client.post(path, content=body, headers=self.headers("POST", path, body, **sign))

    def get(self, path: str):
        return self.client.get(path, headers=self.headers("GET", path, b""))

    def payout(self, reference: str, scenario: str = "0000", amount: int = 20000, **extra: Any):
        return self.post("/v1/yo/payouts", {"reference": reference, "amount": amount, "msisdn": PHONE + scenario, "narrative": "Synthetic test payout", **extra})

    def status(self, reference: str):
        return self.post("/v1/yo/status", {"reference": reference})

    def sent(self) -> int:
        return self.mock.count("acwithdrawfunds")


@pytest.fixture
def make_gateway(tmp_path):
    def build(**over: str) -> Gateway:
        return Gateway(load_settings(base_env(tmp_path, **over)), MockYo(), Clock())

    return build


@pytest.fixture
def gw(make_gateway) -> Gateway:
    return make_gateway()
