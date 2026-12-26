import json

from tests.conftest import PREVIOUS_SECRET

BODY = json.dumps({"reference": "AR-auth-0001", "amount": 1000, "msisdn": "256770000000", "narrative": "Synthetic test payout"}).encode()
PATH = "/v1/yo/payouts"


def send(gw, headers, body=BODY):
    return gw.client.post(PATH, content=body, headers=headers)


def test_missing_credentials_are_refused_and_nothing_is_sent(gw):
    r = gw.client.post(PATH, content=BODY, headers={"Content-Type": "application/json"})
    assert r.status_code == 401 and r.json() == {"error": "unauthorized"}
    assert gw.sent() == 0 and gw.store.get("AR-auth-0001") is None


def test_wrong_secret_is_refused(gw):
    r = send(gw, gw.headers("POST", PATH, BODY, secret="x" * 40))
    assert r.status_code == 401 and gw.sent() == 0


def test_unknown_key_id_is_refused_with_the_same_reply(gw):
    r = send(gw, gw.headers("POST", PATH, BODY, key_id="sandbox-someone-else"))
    assert r.status_code == 401 and r.json() == {"error": "unauthorized"} and gw.sent() == 0


def test_body_changed_after_signing_is_refused(gw):
    headers = gw.headers("POST", PATH, BODY)
    r = send(gw, headers, BODY.replace(b"1000", b"9000"))
    assert r.status_code == 401 and gw.sent() == 0


def test_signature_for_another_endpoint_is_refused(gw):
    r = send(gw, gw.headers("POST", "/v1/yo/status", BODY))
    assert r.status_code == 401 and gw.sent() == 0


def test_old_timestamp_is_refused(gw):
    r = send(gw, gw.headers("POST", PATH, BODY, ts=int(gw.clock.now) - 121))
    assert r.status_code == 401 and gw.sent() == 0


def test_future_timestamp_is_refused(gw):
    r = send(gw, gw.headers("POST", PATH, BODY, ts=int(gw.clock.now) + 121))
    assert r.status_code == 401 and gw.sent() == 0


def test_replayed_request_is_refused(gw):
    headers = gw.headers("POST", PATH, BODY)
    assert send(gw, headers).status_code == 200
    replay = send(gw, headers)
    assert replay.status_code == 401 and gw.sent() == 1


def test_replay_is_still_refused_after_a_restart(gw):
    headers = gw.headers("POST", PATH, BODY)
    assert send(gw, headers).status_code == 200
    gw.start()
    assert send(gw, headers).status_code == 401 and gw.sent() == 1


def test_previous_secret_works_during_rotation(gw):
    assert send(gw, gw.headers("POST", PATH, BODY, secret=PREVIOUS_SECRET)).status_code == 200


def test_repeated_bad_signatures_are_rate_limited(make_gateway):
    gw = make_gateway(GATEWAY_RATE_AUTH_FAIL_PER_MIN="3")
    for _ in range(3):
        assert send(gw, gw.headers("POST", PATH, BODY, secret="x" * 40)).status_code == 401
    assert send(gw, gw.headers("POST", PATH, BODY)).status_code == 429  # even a valid request waits
    gw.clock.now += 61
    assert send(gw, gw.headers("POST", PATH, BODY)).status_code == 200
