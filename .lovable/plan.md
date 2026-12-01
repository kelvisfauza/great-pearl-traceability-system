# Mobile Admin Approval Companion — Design Plan

## Goal
A small phone app that lets Administrators, Super Admins and Finance approve or reject waiting requests. It changes no approval rules, limits or money movement. It reuses the same accounts, roles, codes and server checks the web system uses today.

## What exists today (confirmed this turn)
- Phone packaging: Capacitor 8 with Android and iOS packages, app id `com.greatagrocoffee.traceability`, Android folder present, bundled web assets (no remote URL).
- Push: FCM HTTP v1 sender in `send-call-push` (secret `FCM_SERVICE_ACCOUNT_JSON`) and a `device_tokens` table. Today it is used for incoming calls only.
- Approval surfaces: `src/pages/Approvals.tsx`, `src/hooks/useUnifiedApprovalRequests.ts` (all approval kinds in one list), `ApproveAction.tsx` (`/approve-action` email links), `MobileApprovalConfirm.tsx` (`/approve-fp/:sessionId` fingerprint confirmation).
- Server approval functions: `handle-approval-action`, `admin-approval-code` (SMS approval code), `fingerprint-approve`, `disburse-approval-request`, `auto-approve-withdrawal`, `overdraft-approve`, `budget-approve-withdrawal`, `approve-payroll-run`, `approve-contract-renewal`, `resend-approval-sms`.
- Rules from project notes: Admin first, Finance last. A second Admin is needed for withdrawals above UGX 150,000. No self-approval and no duplicate approver. Treasury blocks payments when an account is empty. Disabled accounts are blocked. 30-minute inactivity sign-out.

## Key risk found
Much of the approval logic (salary advances, deletions, withdrawals) runs inside the browser hook `useUnifiedApprovalRequests.ts` and writes directly. A second app copying that code would duplicate the rules and could drift. **Step 1 is to move each decision behind one server approval entry point that both web and phone call.**

## Approach
Use a second Capacitor app inside the same project ("Approvals" build target) that shares sign-in and code. This is not a new Lovable project. It opens straight to the approvals inbox, and the full system stays in the existing app.

## Screens
```text
Sign in (email/password + existing OTP/biometric cascade)
   -> Inbox (tabs: Needs me / Waiting others / Done today, with counts)
        -> Request detail (who, amount, reason, wallet/treasury check,
                           approval trail, attachments)
             -> Approve  -> confirm sheet -> code / fingerprint -> result
             -> Reject   -> reason (required) -> confirm -> result
   -> History (my decisions, filters)
   -> Settings (devices, notification types, sign out everywhere)
```
- Only actions the user is allowed to take are shown. The server still decides.
- Clear states for Loading, Already handled by someone else, Expired, Insufficient treasury funds and Offline (read-only, no queued approvals).

## Push notifications
- Each device registers its FCM token (APNs through FCM on iOS) in `device_tokens`, tied to the signed-in user, platform and app target. Tokens are removed on sign-out or disable.
- A new server routine fires when a request enters a stage. It notifies only the people eligible for that stage, never the requester.
- The message contains no amounts or names. Example: "1 withdrawal waiting for your approval". Details load after sign-in.
- Existing SMS and email alerts stay. Push is added on top.

## Secure deep links
- Format: `https://greatpearlcoffeesystem.site/m/approve/<request-id>`, set up as Android App Links and iOS Universal Links, with an in-app scheme fallback.
- A link only identifies a request. It never approves on its own and carries no token that grants rights. Opening it requires a valid session, then a fresh server permission check.
- Existing emailed `/approve-action` token links keep working unchanged.

## Approve / reject flow (server side)
1. Phone calls the single approval entry point with request id, decision, reason and the version it displayed.
2. Server checks: signed in, active and not disabled, role allowed for the current stage, not the requester, not already approved by this person, second-Admin threshold, request not expired.
3. Step-up proof required as today: the SMS approval code (`admin-approval-code`) or fingerprint, with the same limits on tries and expiry.
4. Row lock plus version check; if it changed since it was displayed, reject with "Already handled" and refresh.
5. Record the stage. A Finance-last release hands off to the existing payout functions, keeping treasury checks and never retrying unclear payouts.
6. Write an audit record, then send notices.

## Audit
Each decision records who, role, stage, decision, reason, request version, proof method (code or fingerprint), device id, app version and time. It goes into the existing approval trail and audit logs, and can't be edited. Visible in the web Approval Center.

## Concurrency
- One decision per stage, guarded by a database lock and version compare.
- Requests carry an idempotency key so a double tap or retry can't approve twice.
- The inbox refreshes live; an item another approver handles disappears immediately.

## Device security
- Session stored in secure device storage. Biometric unlock to reopen the app. 30-minute inactivity sign-out kept. Screenshots blocked on detail screens (Android).
- Admin can see and revoke phone sessions in Settings.

## Deployment
- Android: build signed bundle, publish to Play internal testing first, then production. FCM uses the existing Firebase project.
- iOS: Apple Developer account, APNs key uploaded to Firebase, TestFlight then App Store. Needs a Mac with Xcode.
- Release order: server entry point and web switch first, then pilot with 2–3 admins, then everyone.

## Build order
1. Server approval entry point per approval kind; switch the web Approvals page to it (behaviour unchanged, tested per rule).
2. Approval stage notification routine + push sending reused from `send-call-push`.
3. Phone app target, sign-in, inbox, detail, approve and reject.
4. Deep links (domain verification files) and device management.
5. Pilot, store releases.

## Technical details
- New: `approval-decide` function (service-side, row-locked, idempotent), `approval-push-notify` function, `device_tokens` columns for app target, platform and last seen. Grants and RLS per table rules.
- Reused unchanged: OTP/fingerprint functions, payout functions, treasury triggers, settings toggles.
- Tests: no self-approval, second Admin above the threshold, stale version rejected, double submit, disabled user, empty treasury.

## Needs from you
Apple Developer and Google Play accounts, a decision on which roles get the phone app, and confirmation the Firebase project can be used for push.

## Optional ideas
- Batch approve for low-value meal plans.
- Apple Watch / Android wear quick view (read-only).
