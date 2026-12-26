import pytest

from tests.conftest import PHONE


def test_accepted_payout_is_recorded_as_pending_and_sent_once(gw):
    r = gw.payout("AR-pend-0001")
    body = r.json()
    assert r.status_code == 200
    assert (body["state"], body["state_reason"], body["duplicate"]) == ("pending", "provider_accepted_pending", False)
    assert body["provider"]["transaction_reference"] == "MOCK-AR-pend-0001"
    assert body["msisdn_masked"] == "25677*****00" and PHONE + "0000" not in r.text
    assert gw.sent() == 1
    sent = gw.mock.calls[0]
    assert sent["PrivateTransactionReference"] == "AR-pend-0001" and sent["Amount"] == "20000" and sent["NonBlocking"] == "TRUE"
    assert "AccountProviderCode" not in sent and "ExternalReference" not in sent


def test_immediate_success(gw):
    body = gw.payout("AR-succ-0001", "0001").json()
    assert (body["state"], body["next_action"]) == ("succeeded", "none")


def test_same_reference_again_returns_the_saved_record_and_is_not_resent(gw):
    first = gw.payout("AR-dupl-0001").json()
    again = gw.payout("AR-dupl-0001")
    assert again.status_code == 200 and again.json() == {**first, "duplicate": True}
    assert gw.sent() == 1


@pytest.mark.parametrize("change", [{"amount": 20001}, {"scenario": "0001"}, {"narrative": "Different purpose"}, {"account_provider_code": "MTN"}])
def test_same_reference_with_different_details_is_a_conflict(gw, change):
    gw.payout("AR-conf-0001")
    r = gw.payout("AR-conf-0001", **change)
    assert r.status_code == 409 and r.json() == {"error": "reference_conflict"}
    assert gw.sent() == 1 and gw.store.get("AR-conf-0001")["amount"] == 20000


def test_timeout_is_uncertain_and_never_resent(gw):
    body = gw.payout("AR-time-0001", "0006").json()
    assert (body["state"], body["state_reason"]) == ("uncertain", "provider_timeout")
    assert body["resend_allowed"] is False and body["next_action"] == "status_lookup_then_manual_reconciliation"
    again = gw.payout("AR-time-0001", "0006").json()
    assert again["state"] == "uncertain" and again["duplicate"] is True
    assert gw.sent() == 1


@pytest.mark.parametrize(
    "scenario,reason",
    [
        ("0007", "provider_reply_unreadable"),
        ("0012", "provider_reply_unreadable"),
        ("0008", "provider_http_500"),
        ("0005", "provider_indeterminate"),
        ("0011", "provider_reported_possible_duplicate"),
    ],
)
def test_unknown_provider_replies_are_uncertain(gw, scenario, reason):
    body = gw.payout("AR-unkn-0001", scenario).json()
    assert (body["state"], body["state_reason"]) == ("uncertain", reason)
    gw.payout("AR-unkn-0001", scenario)
    assert gw.sent() == 1


@pytest.mark.parametrize(
    "scenario,reason",
    [("0003", "provider_rejected"), ("0004", "provider_rejected_before_processing"), ("0010", "provider_ip_not_allowlisted")],
)
def test_provider_rejection_is_an_explicit_failure(gw, scenario, reason):
    body = gw.payout("AR-fail-0001", scenario).json()
    assert (body["state"], body["state_reason"]) == ("failed", reason)
    assert body["next_action"] == "new_release_through_normal_approval_with_new_reference"
    again = gw.payout("AR-fail-0001", scenario).json()  # a failed reference is never reused
    assert again["state"] == "failed" and again["duplicate"] is True and gw.sent() == 1


def test_awaiting_authorization_is_pending_not_failed(gw):
    body = gw.payout("AR-auth-0002", "0002").json()
    assert (body["state"], body["state_reason"]) == ("pending", "provider_awaiting_authorization")


def test_connection_never_made_is_a_failure_because_nothing_was_sent(gw):
    body = gw.payout("AR-conn-0001", "0009").json()
    assert (body["state"], body["state_reason"]) == ("failed", "not_sent_connection_not_made")
    assert gw.sent() == 0


def test_payouts_are_off_unless_switched_on(make_gateway):
    gw = make_gateway(GATEWAY_PAYOUTS_ENABLED="false", GATEWAY_MAX_PAYOUT_UGX="")
    r = gw.payout("AR-off-00001")
    assert r.status_code == 503 and r.json() == {"error": "payouts_disabled"}
    assert gw.sent() == 0 and gw.store.get("AR-off-00001") is None


def test_no_durable_record_means_no_provider_call(gw, monkeypatch):
    def broken(*args, **kwargs):
        raise OSError("disk full")

    monkeypatch.setattr(gw.store, "claim", broken)
    r = gw.payout("AR-disk-0001")
    assert r.status_code == 503 and r.json() == {"error": "store_unavailable"}
    assert gw.sent() == 0


def test_outcome_that_cannot_be_saved_is_reported_uncertain_and_stays_blocked(gw, monkeypatch):
    def broken(*args, **kwargs):
        raise OSError("disk full")

    monkeypatch.setattr(gw.store, "finish", broken)
    body = gw.payout("AR-save-0001", "0001").json()  # Yo said SUCCEEDED, but it could not be saved
    assert (body["state"], body["state_reason"]) == ("uncertain", "outcome_not_saved")
    assert gw.payout("AR-save-0001", "0001").json()["state"] == "submitting"
    gw.start()  # restart on the same database
    record = gw.payout("AR-save-0001", "0001").json()
    assert (record["state"], record["state_reason"]) == ("uncertain", "gateway_interrupted_during_submission")
    assert gw.sent() == 1


def test_restart_during_submission_leaves_the_payout_uncertain(gw):
    gw.store.claim("AR-crash-001", "fp", 5000, "25677*****00", "sandbox-tests")
    gw.start()
    record = gw.store.get("AR-crash-001")
    assert (record["state"], record["state_reason"]) == ("uncertain", "gateway_interrupted_during_submission")
    assert gw.sent() == 0


@pytest.mark.parametrize(
    "payload,field",
    [
        ({"reference": "AR-val-00001", "amount": 1000, "msisdn": "0770000000", "narrative": "Synthetic"}, "msisdn"),
        ({"reference": "AR-val-00001", "amount": 1000.5, "msisdn": "256770000000", "narrative": "Synthetic"}, "amount"),
        ({"reference": "AR-val-00001", "amount": "1000", "msisdn": "256770000000", "narrative": "Synthetic"}, "amount"),
        ({"reference": "AR-val-00001", "amount": -5, "msisdn": "256770000000", "narrative": "Synthetic"}, "amount"),
        ({"reference": "bad ref!", "amount": 1000, "msisdn": "256770000000", "narrative": "Synthetic"}, "reference"),
        ({"amount": 1000, "msisdn": "256770000000", "narrative": "Synthetic"}, "reference"),
        ({"reference": "AR-val-00001", "amount": 1000, "msisdn": "256770000000", "narrative": "line one\nline two"}, "narrative"),
        ({"reference": "AR-val-00001", "amount": 1000, "msisdn": "256770000000", "narrative": "Synthetic", "url": "https://example.com"}, "url"),
        ({"reference": "AR-val-00001", "amount": 1000, "msisdn": "256770000000", "narrative": "Synthetic", "method": "acinternaltransfer"}, "method"),
    ],
)
def test_invalid_requests_are_refused_without_echoing_values(gw, payload, field):
    r = gw.post("/v1/yo/payouts", payload)
    assert r.status_code == 422 and r.json() == {"error": "invalid_request", "fields": [field]}
    assert gw.sent() == 0


def test_body_that_is_not_json_is_refused(gw):
    body = b"<AutoCreate/>"
    r = gw.client.post("/v1/yo/payouts", content=body, headers=gw.headers("POST", "/v1/yo/payouts", body))
    assert r.status_code == 422 and gw.sent() == 0


def test_amount_above_the_ceiling_is_refused(gw):
    r = gw.payout("AR-big-00001", amount=1_000_001)
    assert r.status_code == 422 and r.json() == {"error": "amount_out_of_bounds"} and gw.sent() == 0


def test_provider_code_must_be_on_the_allowed_list(gw):
    assert gw.payout("AR-code-0001", account_provider_code="OTHER").status_code == 422
    assert gw.payout("AR-code-0002", account_provider_code="AIRTEL").status_code == 200
    assert gw.mock.calls[0]["AccountProviderCode"] == "AIRTEL"


def test_text_cannot_inject_extra_xml_fields(gw):
    narrative = "Lunch</Narrative><Amount>999999</Amount><Narrative>x & y"
    r = gw.post("/v1/yo/payouts", {"reference": "AR-inj-00001", "amount": 1500, "msisdn": PHONE + "0000", "narrative": narrative})
    assert r.status_code == 200
    sent = gw.mock.calls[0]
    assert sent["Amount"] == "1500" and sent["Narrative"] == narrative


def test_reference_can_be_sent_as_external_reference_when_configured(make_gateway):
    gw = make_gateway(YO_PAYOUT_REFERENCE_TAG="ExternalReference")
    gw.payout("AR-extr-0001")
    assert gw.mock.calls[0]["ExternalReference"] == "AR-extr-0001" and "PrivateTransactionReference" not in gw.mock.calls[0]


def test_payout_rate_limit(make_gateway):
    gw = make_gateway(GATEWAY_RATE_PAYOUT_PER_MIN="2")
    assert gw.payout("AR-rate-0001").status_code == 200
    assert gw.payout("AR-rate-0002").status_code == 200
    r = gw.payout("AR-rate-0003")
    assert r.status_code == 429 and gw.sent() == 2 and gw.store.get("AR-rate-0003") is None
