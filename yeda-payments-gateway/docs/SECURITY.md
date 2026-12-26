# Security notes

## Caller authentication

Every request except `/healthz` carries four headers:

```text
X-YEDA-Key-Id:    sandbox-<name> | prod-<name>
X-YEDA-Timestamp: unix seconds
X-YEDA-Nonce:     16-64 characters [A-Za-z0-9_-], new for every request
X-YEDA-Signature: hex( HMAC-SHA256( secret, "v1\n" METHOD "\n" PATH[?query] "\n" TIMESTAMP "\n" NONCE "\n" sha256hex(body) ) )
```

- Compared with `hmac.compare_digest`; the same amount of work is done for an unknown key id.
- Timestamp must be within `GATEWAY_CLOCK_SKEW_SECONDS` (default 120 s); keep the server clock synced.
- Nonces are saved in the database until they expire, so a replay is refused even after a restart.
- All refusals return the same `401 {"error":"unauthorized"}`; the reason goes only to the audit log.
- Repeated bad signatures from one address are rate limited (default 20 a minute).
- Rotation: put the old secret in `GATEWAY_HMAC_SECRET_PREVIOUS`, the new one in
  `GATEWAY_HMAC_SECRET`, restart, update the caller, then remove the previous one.

Inbound requests cannot be limited by source address, because the caller (hosted Edge Functions)
has no fixed address; that is the reason this gateway exists. The signature is the control.
Optional extra: client certificates (mutual TLS) at the reverse proxy.

## Secrets

| Secret | Lives where | Never |
| --- | --- | --- |
| Yo API username and password | Only in `/etc/yeda-gateway/gateway.env` on the gateway server (root, mode 600) | in the repository, in Lovable/Supabase secrets once migrated, in logs |
| `GATEWAY_HMAC_SECRET` | gateway env file **and** the Edge Functions' server secret `YO_GATEWAY_HMAC_SECRET` | in browser or phone code, in `VITE_` variables |
| `GATEWAY_FINGERPRINT_SECRET` | gateway env file only | shared with anyone |

- **Sandbox and production are separate**: separate servers or at least separate env files and
  databases, separate Yo accounts (sandbox account vs live account), separate HMAC secrets.
  The gateway refuses to start if a `prod-` key is used in sandbox or a `sandbox-` key in production,
  if the Yo address does not match the mode, or if any secret is shorter than 32 characters.
- Generate each secret with `openssl rand -hex 32`. The person who creates it puts it straight
  into the env file and the project's secret store. It is never pasted into chat or email.
- No credential is included in this build. `.env.example` holds names only.
- Back up `gateway.db` (it holds no phone numbers or credentials) but never the env file to shared storage.

## What is stored and logged

- Database: reference, amount, masked phone, state, Yo's status fields, a keyed fingerprint of the
  request (cannot be reversed to the phone number), nonces, and an event trail per reference.
- Audit log (JSON lines on standard output, collected by journald or Docker): event, request id,
  reference, amount, masked phone, outcome, Yo status code, duration.
- Never stored or logged: full phone number, Yo username/password, request XML, signatures.
  Long digit runs inside Yo's messages are masked before they are saved or returned.
- The reverse proxy's access log drops the signature and nonce headers.

## Other controls

- Only five routes exist; interactive docs and the OpenAPI listing are switched off.
- Bodies over 4 KB, non-JSON bodies and unknown fields are refused. No caller text reaches the XML unescaped.
- Yo's replies are parsed with `defusedxml` (no entities, no DTDs) and capped at 64 KB.
- Outgoing calls ignore proxy environment variables, never follow redirects, and verify TLS.
- The service runs as an unprivileged user with a read-only file system apart from its data directory.

## Known limits (decide before go-live)

- The gateway trusts the signed caller that the reference belongs to an approved request. Approval,
  wallet and treasury rules stay where they are today, in the Edge Functions and database.
  Anyone holding the HMAC secret and able to reach the gateway could ask for a payout up to
  `GATEWAY_MAX_PAYOUT_UGX`; protect that secret like the Yo password.
- One process and one SQLite file: fine for YEDA's volume, but run exactly one instance.
- An `uncertain` payout has no button to close it; a person reconciles it against Yo's statement.
- Rate limits are per process and reset on restart.
