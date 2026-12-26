import json
import logging
import pathlib

import pytest

from app.config import ConfigError, load_settings
from app.redact import mask_msisdn, scrub_text
from app.yo_client import YoParseError, parse_response
from app import auth
from tests.conftest import HMAC_SECRET, PHONE, YO_PASSWORD, base_env


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json", "/ybs/task.php", "/v1/yo/transfer", "/v1/yo/airtime", "/v1/proxy", "/"])
def test_only_the_listed_operations_exist(gw, path):
    body = json.dumps({"url": "https://paymentsapi1.yo.co.ug/ybs/task.php"}).encode()
    assert gw.client.get(path).status_code == 404
    assert gw.client.post(path, content=body, headers=gw.headers("POST", path, body)).status_code == 404
    assert gw.mock.calls == []


def test_other_methods_are_refused(gw):
    assert gw.client.put("/v1/yo/payouts").status_code == 405
    assert gw.client.delete("/v1/yo/payouts/AR-dele-0001").status_code == 405
    assert gw.client.get("/v1/yo/balance").status_code == 405


def test_health_check_reveals_nothing(gw):
    r = gw.client.get("/healthz")
    assert r.status_code == 200 and r.json() == {"status": "ok"}


def test_oversized_and_non_json_bodies_are_refused_before_signature_work(gw):
    big = b"{" + b" " * 5000 + b"}"
    assert gw.client.post("/v1/yo/payouts", content=big, headers=gw.headers("POST", "/v1/yo/payouts", big)).status_code == 413
    headers = {**gw.headers("POST", "/v1/yo/payouts", b"{}"), "Content-Type": "text/xml"}
    assert gw.client.post("/v1/yo/payouts", content=b"{}", headers=headers).status_code == 415
    assert gw.mock.calls == []


def test_logs_records_and_replies_hold_no_secret_and_no_full_phone(gw, caplog, tmp_path):
    caplog.set_level(logging.INFO)
    replies = []
    for i, scenario in enumerate(["0000", "0001", "0003", "0006", "0007", "0010"]):
        replies.append(gw.payout(f"AR-redact-{i:03d}", scenario).text)
        replies.append(gw.status(f"AR-redact-{i:03d}").text)
    replies.append(gw.post("/v1/yo/balance", {}).text)
    gw.client.post("/v1/yo/payouts", content=b"{}", headers={"Content-Type": "application/json"})
    gw.store.close()
    stored = b"".join(p.read_bytes() for p in pathlib.Path(tmp_path).glob("gateway.db*")).decode("latin-1")
    everything = caplog.text + "".join(replies) + stored
    assert "payout_outcome" in caplog.text and "auth_rejected" in caplog.text
    for forbidden in [YO_PASSWORD, "mock-yo-username", HMAC_SECRET, "APIPassword", "test-fingerprint-secret"]:
        assert forbidden not in everything
    for scenario in ["0000", "0001", "0003", "0006", "0007", "0010"]:
        assert PHONE + scenario not in everything
    assert "25677*****03" in everything  # the masked form is what gets kept
    assert any(YO_PASSWORD in body for body in gw.mock.bodies)  # the credential went only to the provider


def test_masking_helpers():
    assert mask_msisdn("256772123456") == "25677*****56"
    assert scrub_text("Declined for 256772123456 today") == "Declined for 25677*****56 today"


def test_provider_reply_with_entity_tricks_is_refused():
    evil = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><AutoCreate><Response><Status>OK</Status><StatusMessage>&e;</StatusMessage></Response></AutoCreate>'
    with pytest.raises(YoParseError):
        parse_response(evil)


@pytest.mark.parametrize(
    "over,message",
    [
        ({"YO_API_URL": "https://paymentsapi1.yo.co.ug/ybs/task.php"}, "local fixture"),
        ({"YO_API_URL": "https://sandbox.yo.co.ug/services/yopaymentsdev/task.php"}, "local fixture"),
        ({"YO_MODE": "sandbox", "YO_API_URL": "https://paymentsapi1.yo.co.ug/ybs/task.php"}, "not an allowed address"),
        ({"YO_MODE": "production", "YO_API_URL": "https://paymentsapi1.yo.co.ug/ybs/task.php"}, "set together"),
        ({"GATEWAY_ENV": "production", "YO_MODE": "production", "YO_API_URL": "https://paymentsapi1.yo.co.ug/ybs/task.php"}, "must not be mixed"),
        ({"GATEWAY_ENV": "production", "YO_MODE": "production", "YO_API_URL": "https://example.com/ybs/task.php", "GATEWAY_HMAC_KEY_ID": "prod-main"}, "not an allowed address"),
        ({"GATEWAY_HMAC_KEY_ID": "prod-main"}, "must not be mixed"),
        ({"GATEWAY_HMAC_SECRET": "short"}, "at least 32"),
        ({"GATEWAY_FINGERPRINT_SECRET": HMAC_SECRET}, "must differ"),
        ({"YO_PAYOUT_REFERENCE_TAG": ""}, "YO_PAYOUT_REFERENCE_TAG is required"),
        ({"YO_PAYOUT_REFERENCE_TAG": "InternalReference"}, "YO_PAYOUT_REFERENCE_TAG must be"),
        ({"GATEWAY_MAX_PAYOUT_UGX": ""}, "required when payouts are enabled"),
        ({"YO_API_PASSWORD": ""}, "YO_API_PASSWORD is required"),
        ({"GATEWAY_DB_PATH": ""}, "GATEWAY_DB_PATH is required"),
    ],
)
def test_unsafe_or_incomplete_settings_stop_the_start(tmp_path, over, message):
    with pytest.raises(ConfigError, match=message):
        load_settings(base_env(tmp_path, **over))


def test_defaults_are_sandbox_mock_with_payouts_off(tmp_path):
    env = base_env(tmp_path)
    for name in ["GATEWAY_ENV", "YO_MODE", "GATEWAY_PAYOUTS_ENABLED", "GATEWAY_MAX_PAYOUT_UGX"]:
        del env[name]
    settings = load_settings(env)
    assert (settings.gateway_env, settings.yo_mode, settings.payouts_enabled) == ("sandbox", "mock", False)
    assert YO_PASSWORD not in repr(settings) and HMAC_SECRET not in repr(settings)


def test_signature_matches_the_shared_vector():
    """The same vector is checked in integration/supabase/yo-gateway.test.ts."""
    body = b'{"reference":"AR-vector-0001"}'
    signature = auth.sign("vector-secret-not-a-real-credential-0001", "POST", "/v1/yo/status", "1800000000", "0123456789abcdef0123456789abcdef", body)
    assert signature == pathlib.Path(__file__).with_name("signature_vector.txt").read_text().strip()
