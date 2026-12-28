"""Airtime and collection prompts: same one-request-per-reference rules as payouts."""
import pytest

from tests.conftest import PHONE

FN = "https://live.example.org/functions/v1/"
ON = {"GATEWAY_AIRTIME_ENABLED": "true", "GATEWAY_COLLECTIONS_ENABLED": "true", "GATEWAY_NOTIFY_URL_PREFIXES": FN}


def airtime(gw, reference, scenario="0000", amount=10000):
    return gw.post("/v1/yo/airtime", {"reference": reference, "amount": amount, "msisdn": PHONE + scenario, "narrative": "Synthetic airtime"})


def collect(gw, reference, scenario="0000", amount=20000, **extra):
    return gw.post("/v1/yo/collections", {"reference": reference, "amount": amount, "msisdn": PHONE + scenario, "narrative": "Synthetic collection", **extra})


def test_airtime_is_sent_once_with_the_airtime_method_and_no_reference_tag(make_gateway):
    gw = make_gateway(**ON)
    r = airtime(gw, "AIR-test-0001", "0001")
    assert r.status_code == 200 and r.json()["state"] == "succeeded"
    again = airtime(gw, "AIR-test-0001", "0001").json()
    assert again["duplicate"] is True and again["state"] == "succeeded"
    assert gw.mock.count("acsendairtimemobile") == 1 and gw.sent() == 0
    sent = gw.mock.calls[0]
    assert (sent["Amount"], sent["Account"], sent["NonBlocking"]) == ("10000", PHONE + "0001", "TRUE")
    assert "PrivateTransactionReference" not in sent and "ExternalReference" not in sent and "InstantNotificationUrl" not in sent


def test_airtime_reference_tag_is_sent_only_when_configured(make_gateway):
    gw = make_gateway(**ON, YO_AIRTIME_REFERENCE_TAG="ExternalReference")
    airtime(gw, "AIR-test-0002")
    assert gw.mock.calls[0]["ExternalReference"] == "AIR-test-0002"


def test_airtime_is_off_unless_switched_on_and_payouts_are_on(make_gateway):
    off = make_gateway()
    r = airtime(off, "AIR-test-0003")
    assert r.status_code == 503 and r.json() == {"error": "airtime_disabled"}
    stopped = make_gateway(**ON, GATEWAY_PAYOUTS_ENABLED="false", GATEWAY_MAX_PAYOUT_UGX="")
    r = airtime(stopped, "AIR-test-0003")
    assert r.status_code == 503 and r.json() == {"error": "payouts_disabled"}
    assert off.mock.calls == [] and stopped.mock.calls == [] and off.store.get("AIR-test-0003") is None


def test_airtime_has_its_own_lower_limit(make_gateway):
    gw = make_gateway(**ON)
    r = airtime(gw, "AIR-test-0004", amount=50001)
    assert r.status_code == 422 and r.json() == {"error": "amount_out_of_bounds"}
    assert airtime(gw, "AIR-test-0005", amount=50000).status_code == 200
    assert gw.mock.count("acsendairtimemobile") == 1


def test_airtime_timeout_is_uncertain_and_never_resent(make_gateway):
    gw = make_gateway(**ON)
    body = airtime(gw, "AIR-test-0006", "0006").json()
    assert (body["state"], body["resend_allowed"]) == ("uncertain", False)
    airtime(gw, "AIR-test-0006", "0006")
    assert gw.mock.count("acsendairtimemobile") == 1


def test_airtime_refused_for_address_is_a_clear_failure(make_gateway):
    gw = make_gateway(**ON)
    body = airtime(gw, "AIR-test-0007", "0010").json()
    assert (body["state"], body["state_reason"]) == ("failed", "provider_ip_not_allowlisted")


def test_a_reference_cannot_be_reused_for_another_kind_of_request(make_gateway):
    gw = make_gateway(**ON)
    gw.payout("MIX-test-0001")
    assert airtime(gw, "MIX-test-0001", amount=20000).status_code == 409
    assert collect(gw, "MIX-test-0001").status_code == 409
    assert gw.sent() == 1 and len(gw.mock.calls) == 1


def test_collection_prompt_carries_both_references_and_the_allowed_callbacks(make_gateway):
    gw = make_gateway(**ON)
    r = collect(gw, "MILL-test-0001", account_provider_code="MTN", provider_reference_text="Milling UGX 20,000", notify_url=FN + "milling-momo-callback?secret=abc", failure_url=FN + "milling-momo-callback?secret=abc")
    body = r.json()
    assert r.status_code == 200 and (body["state"], body["state_reason"]) == ("pending", "provider_accepted_pending")
    assert "secret=abc" not in r.text
    sent = gw.mock.calls[0]
    assert sent["Method"] == "acdepositfunds"
    assert sent["ExternalReference"] == sent["PrivateTransactionReference"] == "MILL-test-0001"
    assert sent["InstantNotificationUrl"] == sent["FailureNotificationUrl"] == FN + "milling-momo-callback?secret=abc"
    assert (sent["AccountProviderCode"], sent["ProviderReferenceText"]) == ("MTN", "Milling UGX 20,000")
    collect(gw, "MILL-test-0001", account_provider_code="MTN", provider_reference_text="Milling UGX 20,000", notify_url=FN + "milling-momo-callback?secret=abc", failure_url=FN + "milling-momo-callback?secret=abc")
    assert gw.mock.count("acdepositfunds") == 1


@pytest.mark.parametrize("url", ["https://evil.example.org/functions/v1/x", "http://live.example.org/functions/v1/x", "https://live.example.org.evil.io/functions/v1/x", "https://user@live.example.org/functions/v1/x"])
def test_collection_callbacks_to_any_other_address_are_refused_before_yo_is_asked(make_gateway, url):
    gw = make_gateway(**ON)
    r = collect(gw, "MILL-test-0002", notify_url=url)
    assert r.status_code == 422 and r.json() == {"error": "notify_url_not_allowed"}
    r = collect(gw, "MILL-test-0002", failure_url=url)
    assert r.status_code == 422
    assert gw.mock.calls == [] and gw.store.get("MILL-test-0002") is None


def test_collections_are_off_unless_switched_on_and_work_while_payouts_are_stopped(make_gateway):
    off = make_gateway()
    r = collect(off, "MILL-test-0003")
    assert r.status_code == 503 and r.json() == {"error": "collections_disabled"} and off.mock.calls == []
    stopped = make_gateway(**ON, GATEWAY_PAYOUTS_ENABLED="false", GATEWAY_MAX_PAYOUT_UGX="")
    assert collect(stopped, "MILL-test-0004").json()["state"] == "pending"


def test_collection_status_lookup_uses_the_same_reference(make_gateway):
    gw = make_gateway(**ON)
    collect(gw, "MILL-test-0005", "0001")
    assert gw.status("MILL-test-0005").json()["lookup"] == "succeeded"


def test_extra_fields_are_refused(make_gateway):
    gw = make_gateway(**ON)
    r = gw.post("/v1/yo/airtime", {"reference": "AIR-test-0008", "amount": 1000, "msisdn": PHONE + "0000", "narrative": "Synthetic airtime", "notify_url": FN + "x"})
    assert r.status_code == 422 and gw.mock.calls == []
