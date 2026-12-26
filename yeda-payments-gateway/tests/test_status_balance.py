def test_uncertain_payout_is_resolved_by_status_lookup_never_by_resending(gw):
    assert gw.payout("AR-look-0001", "0006").json()["state"] == "uncertain"  # reply timed out
    r = gw.status("AR-look-0001").json()
    assert (r["lookup"], r["payout"]["state"]) == ("pending", "pending")
    gw.mock.transactions["AR-look-0001"] = "SUCCEEDED"
    r = gw.status("AR-look-0001").json()
    assert (r["lookup"], r["payout"]["state"], r["payout"]["state_reason"]) == ("succeeded", "succeeded", "provider_status_succeeded")
    assert gw.sent() == 1 and gw.mock.count("actransactioncheckstatus") == 2
    assert gw.mock.calls[-1]["PrivateTransactionReference"] == "AR-look-0001"


def test_lookup_can_confirm_a_failure(gw):
    gw.payout("AR-look-0002", "0006")
    gw.mock.transactions["AR-look-0002"] = "FAILED"
    r = gw.status("AR-look-0002").json()
    assert (r["lookup"], r["payout"]["state"], r["payout"]["state_reason"]) == ("failed", "failed", "provider_status_failed")


def test_not_found_at_provider_keeps_the_payout_uncertain(gw):
    gw.payout("AR-look-0003", "0007")  # unreadable reply; the stand-in holds no transaction
    r = gw.status("AR-look-0003").json()
    assert (r["lookup"], r["provider"]["status_code"], r["payout"]["state"]) == ("not_found", "-30", "uncertain")


def test_indeterminate_at_provider_stays_uncertain(gw):
    gw.payout("AR-look-0004", "0005")
    r = gw.status("AR-look-0004").json()
    assert (r["lookup"], r["payout"]["state"]) == ("indeterminate", "uncertain")


def test_lookup_that_cannot_reach_the_provider_changes_nothing(gw):
    gw.payout("AR-look-0005", "0006")
    gw.mock.status_mode = "timeout"
    r = gw.status("AR-look-0005").json()
    assert (r["lookup"], r["provider"], r["payout"]["state"]) == ("unavailable", None, "uncertain")


def test_a_confirmed_success_is_never_downgraded(gw):
    gw.payout("AR-look-0006", "0001")
    gw.mock.transactions["AR-look-0006"] = "FAILED"
    r = gw.status("AR-look-0006").json()
    assert (r["lookup"], r["payout"]["state"]) == ("failed", "succeeded")
    assert gw.store.events("AR-look-0006")[-1]["event"] == "status_lookup_no_change"


def test_success_reported_for_a_recorded_failure_needs_a_person(gw):
    gw.payout("AR-look-0007", "0003")
    gw.mock.transactions["AR-look-0007"] = "SUCCEEDED"
    r = gw.status("AR-look-0007").json()
    assert (r["payout"]["state"], r["payout"]["state_reason"]) == ("uncertain", "status_contradicts_recorded_failure")


def test_lookup_of_a_reference_the_gateway_never_sent(gw):
    gw.mock.transactions["DEP-legacy-0001"] = "SUCCEEDED"
    r = gw.status("DEP-legacy-0001").json()
    assert (r["lookup"], r["payout"]) == ("succeeded", None)
    assert gw.store.get("DEP-legacy-0001") is None and gw.sent() == 0


def test_saved_record_can_be_read_without_calling_the_provider(gw):
    gw.payout("AR-read-0001", "0006")
    before = len(gw.mock.calls)
    r = gw.get("/v1/yo/payouts/AR-read-0001")
    assert r.status_code == 200 and r.json()["state"] == "uncertain" and len(gw.mock.calls) == before
    assert gw.get("/v1/yo/payouts/AR-none-0001").status_code == 404


def test_balance_inquiry(gw):
    r = gw.post("/v1/yo/balance", {})
    assert r.status_code == 200
    assert r.json() == {
        "balances": [{"currency": "UGX-MTNMM", "balance": "150000.00"}, {"currency": "UGX-WARIDMM", "balance": "50500.50"}],
        "total_ugx": "200500.50",
    }
    assert gw.mock.calls[0]["Method"] == "acacctbalance" and gw.sent() == 0


def test_balance_reports_an_address_that_is_not_allowlisted(gw):
    gw.mock.balance_mode = "ip_not_allowed"
    r = gw.post("/v1/yo/balance", {})
    assert r.status_code == 502 and r.json()["error"] == "provider_ip_not_allowlisted" and r.json()["provider_status_code"] == "-21"


def test_balance_when_provider_does_not_answer(gw):
    gw.mock.balance_mode = "timeout"
    r = gw.post("/v1/yo/balance", {})
    assert r.status_code == 502 and r.json() == {"error": "provider_unreachable"}
