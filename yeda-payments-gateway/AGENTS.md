# yeda-payments-gateway

- Standalone Python (FastAPI) service for YEDA's own fixed-address server; outside the web and phone build. Why: Yo allowlists one outgoing address.
- Only five Yo operations (payout, airtime, collection prompt, status lookup, balance); never add generic forwarding, and collection callbacks only to the configured address prefixes. Why: it must not become an open proxy.
- One Yo request per reference, saved before the call; never add a retry or resend. Why: an unknown outcome must go to status lookup and a person.
- Callers are Edge Functions through integration/supabase/yo-gateway.ts (deployed copy: supabase/functions/_shared/yo-gateway.ts, keep both the same), off by default; never browser or phone code. Why: the signing key and Yo credentials stay server-side.
- Tests use fixtures/mock_yo.py only; never point tests at Yo. Run: python -m pytest -q.
