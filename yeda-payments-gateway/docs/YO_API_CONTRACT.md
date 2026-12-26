# Yo! Payments XML contract used by the gateway

Sources read on 23 Dec 2026 (nothing was sent to Yo):

- **S1** Yo! Payments *API Specification v2.1* (Yo Uganda Limited), as published at
  speakerdeck.com/fordarnold/yo-payments-api-doc. Old (2011-2012) but it is Yo's own document.
- **S2** Yo's own client libraries: github.com/YO-Uganda/YoPaymentsPHP (`YoAPI.php`) and
  github.com/YO-Uganda/YoPaymentsPython (`yopayments.py`).
- **S3** What YEDA's live Edge Functions send today (`supabase/functions/_shared/yo-payments.ts`,
  `yo-status.ts`, `sync-yo-balance`). This shows what Yo currently accepts from YEDA, not a specification.

Yo's current specification PDF is given to account holders and was not available here.
**Ask Yo for the current version and re-check every row marked "confirm" before any real payout.**

## Transport

| Item | Value | Source |
| --- | --- | --- |
| Production URLs | `https://paymentsapi1.yo.co.ug/ybs/task.php`, `https://paymentsapi2.yo.co.ug/ybs/task.php` | S1 3.6, S2 |
| Sandbox URL | `https://sandbox.yo.co.ug/services/yopaymentsdev/task.php` | S2 |
| Method, headers | `POST`, `Content-Type: text/xml`, `Content-transfer-encoding: text` | S1 3.2.1, S2 |
| Envelope | `<AutoCreate><Request><APIUsername/><APIPassword/><Method/>...</Request></AutoCreate>` | S1 3.2.2 |
| Source address check | Status code `-21`: "Your IP address is not permitted to carry out transactions on this account." | S1 10 |

The gateway verifies Yo's TLS certificate (Yo's sample library switches that check off; the gateway does not).

## Payout: `acwithdrawfunds`

| Field | Sent | Source / note |
| --- | --- | --- |
| `NonBlocking` | `TRUE` | S1 4, S2, S3 |
| `Amount` | whole shillings | S1 4, S3 |
| `Account` | `256XXXXXXXXX`, no `+` | S1 4.1 |
| `AccountProviderCode` | only if the caller sends one from `YO_ACCOUNT_PROVIDER_CODES` | Optional in S1 4.1. **Confirm** the code list (S1 section 11 was not readable); `MTN` / `AIRTEL` are what S3 sends today |
| `Narrative` | mandatory text | S1 4.1 |
| YEDA reference | in the tag named by `YO_PAYOUT_REFERENCE_TAG` | **Confirm.** S3 sends `PrivateTransactionReference`. S1/S2 document `ExternalReference` for this request, and S2 describes the lookup's `PrivateTransactionReference` as "the External Reference that was used". No default is built in. |

Not sent: `InternalReference`, `ProviderReferenceText`, `NarrativeFile*`,
`TransactionLimitAccountIdentifier`, `PublicKeyAuthenticationNonce`,
`PublicKeyAuthenticationSignatureBase64`. S2 supports a signed-payout option (RSA signature over
username, amount, account, narrative, reference and nonce). **Confirm** with Yo whether YEDA's
account requires it; if so it must be added before go-live.

Reply fields read: `Status`, `StatusCode`, `StatusMessage`, `ErrorMessage`, `TransactionStatus`,
`TransactionReference`, `MNOTransactionReferenceId` (S1 3.3-3.5, S2).

| Yo reply | Gateway outcome | Basis |
| --- | --- | --- |
| `OK`, code `0`, `SUCCEEDED` | `succeeded` | S1 3.3 |
| `OK`, code `1`, `PENDING` | `pending` | S1 3.5, 4.4 |
| code `-22` | `pending` (awaiting authorisation) | S1 10: "DO NOT RE-SUBMIT THIS TRANSACTION UNLESS YOU ARE SURE IT HAS FAILED OR WAS REJECTED" |
| `ERROR`, `TransactionStatus` `FAILED` | `failed` | S1 3.4 |
| `ERROR`, code below zero (other than `-22`, `-8`) | `failed` | S1 10.1: the request failed and no transaction was created |
| code `-21` | `failed`, reason `provider_ip_not_allowlisted` | S1 10 |
| `TransactionStatus` `INDETERMINATE` | `uncertain` | S1 3.4 |
| code `-8` ("likely a duplicate transaction") | `uncertain` | An earlier submission may exist |
| `ERROR` with code above zero and no `FAILED` | `uncertain` | S1 10.3: "may have failed or may have succeeded" |
| anything else, unreadable XML, HTTP status other than 200, timeout | `uncertain` | fail safe |
| connection never made (refused, DNS, TLS, connect timeout) | `failed`, reason `not_sent_connection_not_made` | nothing left the server |

## Status lookup: `actransactioncheckstatus`

Sent: `PrivateTransactionReference` = YEDA's reference (S2; same as S3). This method is not in S1
v2.1; it comes from Yo's libraries and current live use. `TransactionStatus` values: `SUCCEEDED`,
`FAILED`, `PENDING`, `INDETERMINATE` (S1 mini-statement and general reply sections, S2). Code `-30` = "The transaction was not found" (S1 10).

| Yo reply | Lookup result | Effect on a saved payout |
| --- | --- | --- |
| `SUCCEEDED` | `succeeded` | `pending`/`uncertain` become `succeeded`; a recorded `failed` becomes `uncertain` for a person to reconcile |
| `FAILED` | `failed` | `pending`/`uncertain` become `failed`; a `succeeded` is never downgraded |
| `PENDING` | `pending` | `uncertain` becomes `pending` |
| `INDETERMINATE` | `indeterminate` | stays or becomes `uncertain` |
| `ERROR` `-30` | `not_found` | no change |
| other / no answer | `unknown` / `unavailable` | no change |

Difference from today's live code: it also treats `COMPLETED` as success and `EXPIRED` /
`CANCELLED` as failure. Those values are not in the sources above, so the gateway reports them
as `unknown`. **Confirm** with Yo before switching any status caller over.

## Balance: `acacctbalance`

No parameters (S1 8.1). Reply: `Balance/Currency/{Code,Balance}`; the `Balance` section is absent
until the account has had a transaction (S1 8). The gateway returns each currency as text and
`total_ugx` = sum of codes starting `UGX`, the same sum the live `sync-yo-balance` function uses
(which therefore includes any UGX airtime wallets).

## Deliberately not offered

Collections (`acdepositfunds`), airtime (`acsendairtimemobile`), internal transfers,
mini-statements, KYC lookup, and Yo's callbacks to YEDA (inbound, they do not use YEDA's
outgoing address). Collections and airtime are in live use today and are listed in
`INTEGRATION_PLAN.md` as a later, separately reviewed step.
