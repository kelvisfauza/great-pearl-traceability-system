# YEDA Payments Gateway (sandbox build)

A small, standalone FastAPI service that YEDA owns and runs on its own server with one
fixed public IPv4 address, so Yo! Payments can allowlist that address. It forwards exactly
five Yo operations (payout, airtime, collection prompt, status lookup, balance) and nothing else.

**Status: sandbox build for review. Not deployed. Not connected to the live system.**
No server was provisioned, no real credential exists anywhere in this folder, no request
was sent to Yo, and the fixed address and Yo allowlisting are **not** verified.

| Endpoint | Yo method | Purpose |
| --- | --- | --- |
| `POST /v1/yo/payouts` | `acwithdrawfunds` | Send one already-approved payout, once |
| `POST /v1/yo/status` | `actransactioncheckstatus` | Look up a transaction by YEDA's reference |
| `POST /v1/yo/balance` | `acacctbalance` | Read the Yo account balances |
| `GET /v1/yo/payouts/{reference}` | none | Read the gateway's saved record (no Yo call) |
| `GET /healthz` | none | Liveness only |

There is no generic forwarding: no URL, method name or raw XML is accepted from the caller.

## Rules the gateway enforces

- **Signed callers only.** HMAC-SHA256 over method, path, timestamp, nonce and body hash;
  constant-time comparison; requests older or newer than 120 s and repeated nonces are refused.
- **The caller's approved reference is the idempotency key.** The gateway never invents one.
  The payout is saved durably *before* Yo is called; no saved record means no call.
- **Same reference again** returns the saved record and never calls Yo again, whatever the state.
  **Same reference with different details** is refused with `409 reference_conflict`.
- **No automatic resend.** One request to Yo per reference, ever. There is no retry loop.
- **Explicit outcomes:** `succeeded`, `pending`, `failed`, `uncertain` (and `submitting` while in flight).
  - `failed` only when Yo clearly refused, or the connection was never made.
  - `uncertain` for a timeout, broken connection, HTTP error, unreadable or unrecognised reply,
    `INDETERMINATE`, or a gateway restart mid-call. Next step is a status lookup, then a person.
- **Fails closed.** Payouts are off unless `GATEWAY_PAYOUTS_ENABLED=true`; unsafe or incomplete
  settings stop the start; the live Yo address is refused unless production mode is set end to end.
- **Nothing sensitive is kept or logged.** Phone numbers are masked (`25677*****56`) in logs,
  replies and the database; Yo credentials and signatures are never written anywhere.
- Strict input validation, small body limit, per-operation rate limits, JSON audit lines.

## Layout

```text
app/            the service (config, auth, store, yo_client, main)
fixtures/       mock_yo.py: local stand-in for Yo, used by tests and sandbox runs
tests/          synthetic tests (pytest); no network, no real numbers
integration/    switched-off adapter for Edge Functions + its tests (not wired in)
deploy/         Caddyfile (HTTPS), systemd unit, firewall and outgoing-address scripts
tools/          gateway_call.py: signed read-only checks (cannot send a payout)
docs/           YO_API_CONTRACT, SECURITY, DEPLOYMENT, INTEGRATION_PLAN, TEST_REPORT
```

## Run the tests

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q                      # gateway
bun test integration/supabase                      # adapter (from the repository root: bun test yeda-payments-gateway/integration/supabase)
```

## Run the sandbox on one machine (loopback only)

```bash
cp .env.example /tmp/gateway.env   # fill the two secrets with `openssl rand -hex 32`, set GATEWAY_DB_PATH
set -a; . /tmp/gateway.env; set +a
.venv/bin/uvicorn fixtures.mock_yo:build_server --factory --host 127.0.0.1 --port 9099 &
.venv/bin/uvicorn app.main:app_from_env --factory --host 127.0.0.1 --port 8000 --workers 1
```

Read `docs/DEPLOYMENT.md` before any server work and `docs/INTEGRATION_PLAN.md` before
connecting anything.
