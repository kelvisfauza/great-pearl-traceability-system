# Integration plan (design only; nothing is wired in)

The live Edge Functions are untouched by this build. `integration/supabase/yo-gateway.ts` is
not inside `supabase/functions`, is imported by nothing, and returns "off" unless the server
secret `YO_GATEWAY_ENABLED` is exactly `true` **and** `YO_GATEWAY_URL` (https), `YO_GATEWAY_KEY_ID`
and `YO_GATEWAY_HMAC_SECRET` are set. None of those secrets has been created.

Every caller is server-side. No browser or phone code calls the gateway, and none should:
the signing secret must never leave the server.

## What stays exactly as it is

- Who may approve and release (Admin first, Finance last, second approver above UGX 150,000,
  phone-only approvals), wallet and treasury securing, fees, refunds, alerts, SMS.
- GosentePay, cash and bank paths. Provider choice stays with the existing screens.
- The reference each function already saves (`payout_ref`, ledger reference). The gateway receives
  that same value; it does not create references and the functions do not create extra ones for it.
- Yo's callbacks into YEDA (`gosentepay-callback`, `milling-momo-callback`): inbound, not affected.

## Where Yo is called today (checked in the code on 23 Dec 2026)

| Group | Edge Functions | Yo method | Gateway route |
| --- | --- | --- | --- |
| Payouts that already pass their own reference | `disburse-approval-request`, `budget-approve-withdrawal`, `finance-partial-payment`, `process-provider-submission`, `quotation-notify` | `acwithdrawfunds` | `POST /v1/yo/payouts` |
| Payouts that send **no** reference today | `meal-disbursement`, `service-provider-payout`, `support-staff-perdiem`, `ussd-advance-disburse`, `ussd-payment-success`, `trigger-salary-remittance`, `finance-wallet-withdraw`, `admin-wallet-operation`, `process-overtime-payout`, `gosentepay-payout` | `acwithdrawfunds` | same, **after** each is given a saved reference (below) |
| Status lookups | `check-payout-status`, `check-withdrawal-status`, `gosentepay-check-status`, `gosentepay-callback`, `milling-momo-check-status`, `milling-momo-callback` | `actransactioncheckstatus` | `POST /v1/yo/status` |
| Balance | `sync-yo-balance` | `acacctbalance` | `POST /v1/yo/balance` |
| Collections (money in) | `gosentepay-deposit`, `milling-momo-collect`, `treasury-momo-deposit` | `acdepositfunds` | not offered yet |
| Airtime | `process-monthly-allowances`, `hr-airtime-batch`, `prepay-june-allowances`, one-off `dispatch-*` / `send-airtime-*` | `acsendairtimemobile` | not offered yet |
| Retired | `instant-withdrawal` (rejects all calls) | - | none |

Important consequence: Yo checks the source address for the **account**, so once Yo allowlists only
the gateway's address, collections and airtime sent directly from Edge Functions would be refused
(code -21) as well. Before Yo is asked to enforce the allowlist, either those two operations are
added to the gateway (separate review), or Yo confirms the restriction can apply to payouts only.

## The single switch point

All payouts go through `yoPayout()` in `_shared/yo-payments.ts`, and most status lookups through
`resolveYoTransactionStatus()` in `_shared/yo-status.ts`. The adapter returns the same shapes those
helpers return, so the later change is small and in one place:

```text
yoPayout(params)
  cfg = yoGatewayConfig(Deno.env.get)
  if cfg is null            -> today's direct call, unchanged          (default)
  if params.privateRef == "" -> refuse: "no saved reference"           (never invent one)
  else gatewayPayout(cfg, {reference: params.privateRef, ...})
         succeeded -> { success: true,  transactionRef }
         pending   -> { success: true,  transactionRef }  or the existing -22 wording when
                      reason = provider_awaiting_authorization
         failed    -> { success: false, errorMessage }
         uncertain -> throw  (callers such as disburse-approval-request already turn a thrown
                              error into their "uncertain, do not retry, reconcile" path)
```

`resolveYoTransactionStatus` maps `gatewayStatus()`: `succeeded` -> `completed`, `failed` -> `failed`,
everything else (including "gateway unreachable") -> `pending`, as today for not-found.
`sync-yo-balance` uses `gatewayBalance()` and keeps its treasury logic.

## Work each group needs before it is switched

1. **Functions with no reference today.** Each must first save one reference per attempt on its own
   record before calling Yo (as `disburse-approval-request` does with `AR-<id>-<time>`), and pass it
   as `privateRef`. Without that there is no idempotency key and no way to look the payout up.
   This is a change to live money code and is **not** part of this build.
2. **Lost replies in today's code (found while reading, not changed).** `yoPayout()` catches network
   errors and timeouts and returns `success: false`. In `disburse-approval-request` that takes the
   "provider refused" path, which restores the wallet or treasury amount, although Yo may have
   received the request. Only a thrown error reaches its "uncertain" path, and `yoPayout()` never
   throws. Moving to the gateway fixes this for switched callers (uncertain is thrown), but the
   same pattern should be checked in every function in the table before its switch.
3. **Status values.** Agree with Yo whether `COMPLETED`, `EXPIRED`, `CANCELLED` exist (see contract).
4. **Timeouts.** A hosted function has a time limit; the gateway waits up to 60 s for Yo. If the
   function is cut off first, the gateway still records the outcome, and the next step is
   `GET /v1/yo/payouts/{reference}`: `404` proves the request never arrived (nothing was sent).

## Order of work (each step reviewed and approved separately)

| Step | What | Money moved |
| --- | --- | --- |
| 0 | This review. Draft is not merged | none |
| 1 | Deployment prerequisites and stages A-E in `DEPLOYMENT.md` | none |
| 2 | Staging copy with synthetic records: wire `sync-yo-balance` and status lookups behind the switch | none |
| 3 | Same in production: balance and lookups only; compare with direct results for a week | none |
| 4 | `disburse-approval-request` behind the switch; first payout small, chosen by Fauza | one approved payout |
| 5 | Remaining payout functions, one at a time, each after its reference work (item 1) | normal payouts |
| 6 | Decide on collections and airtime, then ask Yo to enforce the allowlist; remove Yo credentials from the Edge Function secrets | none |

Rollback at any step: remove or change `YO_GATEWAY_ENABLED`; callers fall back to the direct call.
A payout already handed to the gateway is never re-sent directly: look it up by its reference.

## Secrets to add later (names only; none exists yet)

`YO_GATEWAY_ENABLED`, `YO_GATEWAY_URL`, `YO_GATEWAY_KEY_ID`, `YO_GATEWAY_HMAC_SECRET` as server
secrets for Edge Functions. Adding a secret in this project takes effect for the live project at
once, so they are to be added only at step 2 or later, with Fauza's confirmation.
