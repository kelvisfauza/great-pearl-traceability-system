# Test report, 23 Dec 2026 (build sandbox only)

All tests use made-up references and made-up phone numbers (`25677000xxxx`) against the local
stand-in for Yo (`fixtures/mock_yo.py`). **No request was sent to Yo's sandbox or production,
no database of the live system was read or written, and no secret was created.**

## What was run

| Run | Result |
| --- | --- |
| `python -m pytest -q` (Python 3.13, versions pinned in `requirements*.txt`) | 90 passed |
| `bun test yeda-payments-gateway/integration/supabase` (adapter) | 6 passed |
| Real processes on 127.0.0.1: stand-in on port 9099, gateway on 8011 (uvicorn, env settings, on-disk database), signed calls with `tools/gateway_call.py` and a signing script, then a restart | behaved as listed below |
| Four deliberate breakages (timeout treated as failure; conflict check removed; masking removed; signature ignored) | each made 3-5 tests fail, then restored to 90 passing |
| `caddy validate` on `deploy/Caddyfile`; `bash -n` and plan output of the two shell scripts | valid |

The first loopback run exposed a fault in the standalone stand-in (it answered 422). The gateway
recorded those payouts as `uncertain`, as designed; the stand-in was corrected and the run repeated.

## Scenarios covered

| Requirement | Test(s) | Observed |
| --- | --- | --- |
| Duplicate, same reference | `test_same_reference_again_returns_the_saved_record_and_is_not_resent` | saved record returned, `duplicate: true`, one Yo request |
| Conflicting payload | `test_same_reference_with_different_details_is_a_conflict` (amount, phone, narrative, provider code) | `409 reference_conflict`, saved record unchanged, one Yo request |
| Invalid auth | `tests/test_auth.py` (11): none, wrong secret, unknown key, changed body, other endpoint, old/future time, replay, replay after restart, rotation, rate limit | `401` with one fixed body; nothing sent |
| Timeout / unknown reply | `test_timeout_is_uncertain_and_never_resent`, `test_unknown_provider_replies_are_uncertain` (unreadable, empty, HTTP 500, INDETERMINATE, possible duplicate) | `uncertain`, `resend_allowed: false`, one Yo request even when asked again |
| Provider rejection | `test_provider_rejection_is_an_explicit_failure` (declined, limit reached, address not allowlisted), `test_awaiting_authorization_is_pending_not_failed` | `failed` with reason; -22 is `pending`; same reference never reused |
| Status lookup | `tests/test_status_balance.py` (9 lookup tests) | uncertain -> pending -> succeeded by lookup only; failure confirmed by lookup; not-found and no-answer change nothing; success never downgraded; contradiction goes to a person |
| Fail closed / safe rollback | payouts off by default; no saved record -> no call; outcome not saved -> reported `uncertain` and still blocked after restart; restart mid-call -> `uncertain`; connection never made -> `failed`, nothing sent; unsafe settings stop the start (14 cases) | as stated |
| Not an open proxy | `test_only_the_listed_operations_exist`, `test_other_methods_are_refused`, unknown fields such as `url` or `method` refused | 404 / 405 / 422, no Yo request |
| Validation and limits | bad phone, decimal or text amount, bad reference, multi-line narrative, oversize body, non-JSON, amount ceiling, provider-code list, XML injection attempt, rate limit | refused; injected text arrives at the stand-in as plain narrative |
| No secret or full phone exposure | `test_logs_records_and_replies_hold_no_secret_and_no_full_phone` plus the loopback run | not present in logs, replies or database files; credential seen only by the stand-in |
| Balance | 3 tests | totals returned; `-21` reported as `provider_ip_not_allowlisted` |
| Adapter | signature matches the gateway's vector; off by default; unreachable gateway, 5xx and 409 are `uncertain`; pre-call refusals are `failed` | passed |

## Not tested

- Yo's real behaviour. The stand-in's replies were written from Yo's specification, not captured
  from Yo. The open items in `YO_API_CONTRACT.md` can only be settled with Yo.
- A real server: fixed outgoing address, DNS, certificate issue, firewall, systemd unit, Docker image.
- The adapter inside a real Edge Function (it is not wired in) and under Deno (run with Bun here).
- Load, long-running stability, and two gateway instances at once (unsupported by design).
