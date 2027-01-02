# Upgrade to TanStack Start (needed before the phone app)
- [x] Foundation, 140 pages, theme, sign-in/role guards carried over; build and strict code check pass.
- [x] Fixed a redirect freeze for signed-out visitors on protected pages; every page opened in a browser signed out and with a stubbed practice administrator session.
- [x] Reviewed 224 services: 223 stay in place (jobs, callbacks, payments, messaging, sign-in); only the fingerprint sign-in notice moved into the app.
- [ ] Owner to click through the preview with a real sign-in, then publish — real signed-in data could not be checked from here.
- [x] Android and iPhone app started in this project (owner confirmed: same accounts and data): Emerald Prestige look, lettering, logo icon and opening screen; checked in the phone preview in light and dark.
- [x] Phone sign-in with existing staff accounts: same email/password (alternate email too), disabled or inactive accounts and rejected phones blocked and signed out (also when the app reopens), verification code on a new or unapproved phone through the existing code service, new phones wait in the existing device approvals with the email link. Seven rule tests pass; all screens checked in the phone preview with practice answers; the four sign-in checks refuse callers who are not signed in.
- [x] Phone Quality Control (view-only): deliveries waiting for assessment with days waiting and overdue after 3 days, the 50 newest finished assessments with readings, price per kg and status, search by supplier or batch; refused without Quality access. Six rule tests pass; checked in the phone preview with practice records only.
- [ ] Phone Quality with a real Quality sign-in — not possible from here without a real account.
- [x] Entering an assessment from the phone: readings, today's reference price, sampling order, price worked out with the website's calculators and shown before saving; rejected lots saved without a price; a head of Quality's save is final, others go for approval. The website's two calculators now share the same formulas file. Twenty rule and save tests pass against a stand-in database; checked in the phone preview with practice records only — no real assessment was saved.
- [x] Withdrawal code that does not arrive: the first code still goes to WhatsApp first; "Send a new code by text and email" on the phone, and Resend on the website, now send a new code by text and email together. Checked with practice answers and the code service's own tests; no real code was sent.
- [x] Phone Vault: Send money to a fellow employee (to a phone number uses the withdrawal request), salary advance request and repayment, overdraft view / turn on / close, and a view of own loans and guaranteed loans. Rule and save tests pass against stand-ins; checked in the phone preview with practice answers only, so no real money moved.
- [x] Phone Vault: ask for a loan (Quick, Long-Term, Pure Salary) with evaluation, guarantor, priced terms and typed-name signature, saved as the website saves it. Rule and save tests pass against stand-ins; checked in the phone preview with practice answers only.
- [x] Phone Vault: repay a loan from own wallet money, with the payoff worked out and checked in the database before anything moves; the website's repayment service now uses the same payoff and no longer trusts the browser to say a loan is closed. Checked on a practice database (30 checks, plus two payments at once) and in the phone preview; no live payment was made.
- [x] Phone Apply for Leave (send a request, see own requests), Suppliers (search, details, deliveries, administrator edit), Treasury (accounts, alerts, provider figures, movements, Super Admin fund and move), Trade (saved prices and 30-day history, view-only) and Dispatch (clearance forms, monitoring forms, dispatch reports, Procurement clearance confirmation). Rule tests pass; checked in the phone preview with practice answers only — nothing real was sent, edited, moved or confirmed.
- [x] Phone IT Department: who is online and a day's sign-ins, unresolved errors (mark as looked into or resolved) and the week's failed texts, the maintenance switch (administrators), and user accounts (administrators: disable/enable with a text, switch permissions). Rule and save tests pass against a stand-in database; checked in the phone preview with practice answers only — maintenance was not switched and no real account was changed.
- [ ] First real use of phone IT after publishing (mark an error, change one permission) — not possible from here without a real sign-in.
- [x] Phone Settings: own profile with editing of phone, address and emergency contact, and for administrators the System Settings list (controls with a phone screen open in the app, the rest open their website control). The website's profile form now saves contact details for ordinary staff too. Tests pass against a stand-in database; checked in the phone preview with practice answers only.
- [ ] Still on the website for IT and Settings: roles, new users, passwords, backups, resending texts, scheduled downtime, name/photo/fingerprint, and most System Settings controls — waits on Fauza's choice of which to bring over.
- [ ] Still on the website for these areas: setting Trade prices, adding a supplier, Treasury bank movements and alert levels, creating/printing/scanning clearance and dispatch forms.
- [ ] First real use after publishing (leave request, supplier edit, treasury move, clearance confirmation) — not possible from here without a real sign-in.
- [ ] Loans on the phone still on the website: repaying by mobile money or with overdraft, top-ups, guarantor replies and the Employee Business Loan — waits on Fauza's choice.
- [x] Website loan and salary-advance repayments that use overdraft now charge the 2.75% access fee (Fauza, 19 Dec 2026), worked out by the server; overdraft is used only when on, unfrozen and with room. 27 practice checks pass on a practice database; no live repayment was made.
- [ ] First real assessment from the phone — a Quality staff member to try one after publishing and compare with the website; not possible from here (no test sign-in, live records must not be used for testing).
- [x] Approving assessments from the phone: a Head of Quality, manager or administrator sees the assessments sent for approval with readings and the submitted price, approves at that price or a changed one (released to Finance), or rejects with a reason; reviews are listed. Only one reviewer's decision can be saved. Sixteen rule and decision tests pass against a stand-in database; checked in the phone preview with practice records only — nothing real was approved (no assessment was waiting on 19 Dec).
- [ ] First real approval from the phone — a Head of Quality to try one after publishing and confirm the lot reaches Finance; not possible from here (no test sign-in, live records must not be used for testing).
- [x] Receiving samples in the lab from the phone: Quality sees the sampling orders still to receive and those in the lab, and confirms a sample with grams, moisture and an optional observation; name and time are recorded. A sample cannot be received twice. Ten rule and save tests pass against a stand-in database; checked in the phone preview with practice records only — no real sample was received (36 real orders were still pending on 19 Dec, the newest from 23 Nov).
- [ ] First real sample received from the phone — Quality staff to try one after publishing; not possible from here (no test sign-in, live records must not be used for testing).
- [x] Phone Inventory (view-only): coffee in stock with Arabica and Robusta totals, batches in stock and the 50 newest sold out, search by batch, coffee type or supplier, and each batch's deliveries and sales; no prices or values; refused without Inventory access. Three rule tests pass; checked in the phone preview with practice records only.
- [ ] Phone Inventory with a real Inventory sign-in — not possible from here without a real account.
- [x] Phone Procurement (view-only): this week's purchases by coffee type with average saved buying prices, the reference prices, the Action Center follow-ups grouped with counts (first 25 per group, tap to call), and suppliers searched by name or code; refused without Procurement access. The website Action Center now reads every saved delivery, so suppliers with older deliveries are no longer listed as never delivered. Six rule tests pass; checked in the phone preview with practice records only.
- [x] Daily procurement report from the phone: figures, observations (required) and notes, filed once per person per day and updated in place, emailed to the administrators through the existing service; a failed email leaves it saved and says so. Eleven rule and save tests pass against a stand-in database and email service; checked in the phone preview with practice answers only — no real report was filed or emailed (no report has ever been filed on the website either, as of 19 Dec).
- [ ] First real daily report from the phone — Procurement staff to file one after publishing and confirm the administrators' email arrives; not possible from here (no test sign-in, live records and emails must not be used for testing).
- [x] Supplier reminder texts from the phone: Call and Send reminder on each follow-up with a phone number; the suggested wording is shown and can be edited, the number comes from the supplier's saved profile, and the existing text service decides (administrators, HR and Finance only; no repeat within 20 hours). Seven rule and send tests pass against a stand-in text service; checked in the phone preview — no real text was sent.
- [ ] First real reminder text from the phone — an administrator to send one after publishing and confirm it arrives; not possible from here (no test sign-in, real texts must not be sent for testing).
- [x] Fixed: Quality staff could not open most deliveries for assessment on the phone ("We could not open this delivery") — the phone only accepted long delivery codes, while most deliveries are numbered like their batch (22 of those waiting on 19 Dec). Two rule tests pass; not tried with a real Quality sign-in.
- [x] Phone Payment Tracker, Procurement Review and Milling (all view-only): balances still owed with every payment stage; the money requests in front of Procurement with sent-back reasons, corrections and the 50 newest decisions; this month's hulling, cash, unpaid, expenses (only for staff who may see them), customers' balances with tap to call, and the 50 newest hulling records. Ten rule tests pass; checked in the phone preview with practice records only.
- [x] Phone EUDR (view-only): documented coffee still available, documented and sold totals, the 50 newest documents and sales with search, and each document's traceable batches and receipts; no sale prices; refused for staff the website refuses, and sales hidden from staff who may not see them. Three rule tests pass; checked in the phone preview with practice records only.
- [x] Phone My Vault with the PIN step: create a PIN, open with it (wrong tries counted and locked by the website's own routine), forgotten PIN through the paid recovery or a free reset code, automatic close after 5 minutes without a touch, and the server must confirm a recent PIN check. Inside: wallet balance through the existing balance check, latest wallet activity, and Loans, Salary advances and Overdraft opening the website. Seventeen rule tests pass against stand-ins; checked in the phone preview with practice answers only — no real PIN was set, checked or recovered and no fee was taken.
- [ ] First real vault opening from the phone — a staff member to open their vault after publishing (and, if they wish, try the free reset code); not possible from here (no test sign-in; the paid recovery takes a real fee and must not be used for testing).
- [x] Withdrawals and deposits in the phone Vault: mobile-money withdrawal with the available amount, the service charge shown before the code, the 5-digit code, then the same request the website saves (Admin then Finance; small ones reviewed automatically as today); mobile-money deposit with the payment prompt and its progress. Both need the open vault. Twenty-one rule and save tests pass against stand-ins; checked in the phone preview with practice answers only — no real code was sent, no request saved and no money moved.
- [ ] First real withdrawal and deposit from the phone — a staff member to try a small one of each after publishing; not possible from here (no test sign-in; real money must not be used for testing). Cash and bank withdrawals, sending money, statements and savings still open the website.
- [x] Recording in phone Milling: a hulling record (charge worked out as on the website, part payment allowed), a payment from a customer who owes, and a new customer; buttons shown only to staff who may record. Eleven rule and save tests pass against a stand-in database; checked in the phone preview with practice records only — no real record was saved.
- [ ] First real Milling record from the phone — Milling staff to record one after publishing and compare with the website; not possible from here. Expenses, mobile-money collection, changing or deleting a record and reports stay on the website.
- [ ] Phone EUDR with a real EUDR or Store sign-in — not possible from here without a real account.
- [x] Clearing and rejecting Procurement Review requests from the phone: simple requests only, through the website's own review routine, with a reason required to reject and a second confirmation; all administrators are told through the existing notice service. Requests needing a vendor account can only be rejected; meal-plan corrections, amount corrections and choosing one administrator stay on the website. Twelve rule and save tests pass against a stand-in database and notice service; checked in the phone preview with practice requests only — no real request was decided and no notice sent.
- [ ] First real Procurement Review decision from the phone — a Procurement reviewer to try one after publishing and confirm the administrators' email and text arrive; not possible from here (no test sign-in, real requests and notices must not be used for testing).
- [ ] Phone Procurement and the website Action Center with a real Procurement sign-in — not possible from here without a real account.
- [ ] Real staff sign-in on the phone app (real code text, approval of a real phone) — owner or a colleague to try it; not possible from here without a real account. Not checked on a real iPhone or Android phone.
- [x] Publish requested by Fauza on 21 Dec (website and the phone app's operations go live together).
- [ ] Google Play (Fauza, 21 Dec; the old Android app was never uploaded, so this is a fresh app): owner to open Publish → Play Store (Android), connect Play Console, create the app with package app.p0ab47c693f364407b03cde1f9684ac9a, press Build and upload, then finish the checklist, listing, testers and release in Play Console — these steps are the owner's.
- [x] Phone home screen: wallet balance (hidden until asked, through the existing balance-check routine with its fee shown before the tap), queues waiting for the person's approval counted as on the website, own requests in progress and last 10 wallet transactions; every read runs as the signed-in person and refuses disabled accounts. Fourteen rule tests pass; checked in the phone preview with practice records; all reads refuse signed-out callers.
- [x] Phone approvals: authorized staff list, review, approve and reject waiting requests and deletion requests through the existing shared checks; requester texts and Finance notification sent as on the website. Checked in the phone preview with practice requests only.
- [ ] Phone approvals with a real approver account and a real request — not possible from here (no test sign-in; live data must not be used for testing).
- [x] Finance approve-and-pay and leave on the phone (21 Dec); first real one by a Finance sign-in still to be tried.
- [x] Phone Lunch Allowances, Per Diem and the Departments look (Fauza, 21 Dec): lunch lists with an Admin's new list (counts as the Admin approval), reject with a reason, and a separate Finance person's release to phones or wallets through the website's own release service; per diem keeps the printed form (enter its number, follow the request); Departments drawn as picture tiles with the coffee-branch banner, also on the home wallet card. Rule and save tests pass against stand-ins; tried in the phone preview with practice records only — no real list was made or released and no real form was sent.
- [ ] First real lunch list and release from the phone, and first real per diem number — Admin, Finance and a staff member to try after publishing and rebuilding the app; not possible from here.
- [x] Phone EUDR dispatch and scanning (Fauza, 21 Dec): record a dispatch (truck, driver, seals, weights; form number given on saving), file its store-and-buyer report once, and scan a photo or PDF onto a clearance form, a dispatch record, a dispatch report or a sale, and open what is attached. Rule and save tests pass against stand-ins; tried in the phone preview with practice records only — no real dispatch, report or document was saved, and the phone camera itself could not be tried there.
- [ ] First real dispatch, report and scan from a phone (camera included), and a sale document by Sales staff — to try after publishing and rebuilding the app; not possible from here.
- [ ] Dispatch on the website only: reports with several trucks or weighbridge tickets, editing a dispatch record, creating and printing clearance forms, replacing an attached document.
- [ ] Edit requests and supplier submissions on the phone — still decided on the website.
- [x] Phone approval alert: while the app is open, approvers get an on-screen alert, a knock and a phone notification with sound when requests are first seen waiting and whenever the number rises; Review opens the list. Four rule tests pass; checked in the phone preview with practice records (the notification sound itself cannot play there).
- [ ] Ring approvers' phones while the app is closed for waiting requests — Firebase is now linked (21 Dec); still needs a database trigger on new waiting requests that sends through the same push sender as calls.
- [x] Calls and messages reach a closed Android phone through Firebase (Fauza, 21 Dec): Firebase project great-pearl-conference linked; the phone saves its push address at sign-in and removes it at sign-out; a call rings with its own ring sound for up to 45 seconds, a message alerts without showing its words. Rule tests pass and Firebase accepted the ring format in test mode; no real phone was rung.
- [x] google-services.json added to the phone app (Fauza attached it 21 Dec; it holds the app's package inside great-pearl-conference). The ring now carries Answer and Decline buttons; Answer opens the app and connects, Decline ends the call.
- [ ] First real ring on a real Android phone with the app closed — needs the rebuilt app installed on a phone (Publish → Play Store, or a test build); could not be tried from here.
- [ ] iPhone ringing while closed — needs Apple's push key; not started.
- [x] Messages and Calls on the phone home screen (Fauza, 21 Dec): the website's own conversations (list, read, send, start one with a colleague, unread count and new-message alert) and voice calls between staff (ring a colleague from Calls or a conversation, answer or decline, mute, end; recent calls; the call is noted in the conversation in the website's words). Rule and save tests pass against stand-ins; tried in the phone preview with practice answers only — no real message was sent and no real colleague was rung.
- [x] Messages and Calls made one WhatsApp-style place (Fauza, 21 Dec): Chats and Calls tabs, last seen and online, voice, video and group calls from a chat, emoji box, photo and document attachments, loudspeaker switch. Tried in the phone preview with practice answers only.
- [ ] First real chat, attachment and voice, video and group call between two real devices — owner to try after publishing and after the phone app is rebuilt (it now also needs the camera, loudspeaker and file-picking parts). Real sound, picture and upload could not be tried from here. Calls ring only while the app is open until push is set up.
- [ ] Home screen with a real staff sign-in (real balance, queues and transactions) — owner or a colleague to try it; not possible from here without a real account.
- [ ] Remove the old Capacitor android folder and packages once the phone app replaces the old Android package — owner's go-ahead needed.

# Saved 2026 Christmas vouchers on the management screen
- [x] Admins see the 12 saved 2026 vouchers under Work Tasks → Christmas Gifts as review-only records with an Assess shortcut that selects the employee; no pay, claim or transfer control. Browser check passed with practice records and made no writes.
- [x] Approvers find the gifts and saved vouchers without hunting: a Christmas Gifts menu entry and page on the website, a pointer with counts at the top of the approval desk, and on the phone a home card plus Christmas Gifts screens to assess and to approve or reject. Phone preview check passed with practice answers; no real gift touched.
- [ ] Website Christmas Gifts page and approval-desk pointer seen with a real administrator sign-in — owner to confirm after publishing.
- [ ] Management to enter and approve full-year 2026 assessments so gifts can open — waits on Admin/Finance decisions.

# Finance V1 approved withdrawal visibility
- [x] Show the shared Awaiting Disbursement list in Withdrawals and Approvals, alongside existing lists, without changing approvals, payment processing or settled records.
- [x] Read the V1 Action needed, shared approval/release flows and V2 Release Payments paths; isolated browser checks of both changed V1 views passed with a synthetic UGX 27,000 request and Release Payment button. Build passed; no payment sent.
- [ ] Verify Gadaffi's actual entry while signed in — user-managed Supabase cannot mint a preview session.

# Historical withdrawal Treasury alerts
- [x] Verified all 21 blocked-payout alerts: every principal is present; 11 withdrawals predate service charges and 10 retain the correct older fee. None involves an overdraft.
- [x] Successful-withdrawal verification and instant-withdrawal refunds now use the charge rule in force when each debit was recorded; current payout checks remain strict.
- [x] Isolated tests passed for pre-charge withdrawals, older fee tiers, incorrect historical fees, historical instant refunds and current missing charges. Resolved exactly 21 verified false alerts with an audit record; zero wallet entries changed and no open Treasury alerts remain.

# Wallet payout and Treasury integrity corrections
- [x] Secure principal plus service charge before every approval-request and Finance-initiated wallet payout; make each attempt reference unique and keep uncertain sends funded and unretryable. Legacy Finance retry/cash/bank and automatic Yo releases use the same boundary; Admin wallet operations retain uncertain debits.
- [x] Reconcile only the current matching attempt, restore only its own debit, and verify a successful payout retains its principal and charge; instant callbacks/pollers atomically restore principal plus fee once.
- [x] Correct Daphine's successful UGX 30,000 payout with its missing UGX 31,600 wallet charge; no payout resent and the old alert resolved.
- [x] Restore the 21 missing lunch-wallet Treasury counterparts totaling UGX 63,000 without changing staff wallet balances, and prevent future gaps.
- [x] Record the exact UGX 10,500 Yo collection charge and reverse the failed withdrawal's UGX 2,200 Fees income without another wallet refund.
- [x] Fifteen handler/provider-reconciliation tests, six provider-accounting tests and two isolated PostgreSQL suites pass; every correction read back and the fresh Treasury difference is UGX 0.
- [x] Deployed all eleven changed edge functions with reported source hashes; final function type checks and application build pass. No live payout or production test transaction was sent.

# Failed withdrawal Treasury alerts
- [x] Record a Treasury alert whenever any withdrawal channel reaches final payout failure, including provider-confirmed bounces; non-withdrawals and unresolved open alerts do not duplicate it.
- [x] Wake the existing Treasury notification path for active admins with email and SMS, using leased claims and retrying only fully failed notification deliveries; payouts, refunds and retry rules are unchanged.
- [x] Ten Deno checks and isolated PostgreSQL coverage passed for scoped failures, all three record types, duplicate suppression, notification claims, wording and wake-failure preservation; deployed without sending live test alerts.

# Frozen wallet withdrawal submissions
- [x] Block new requests at the saved-record boundary and recheck the current freeze status before submission, with a clear reason.
- [x] Five helper tests, isolated PostgreSQL tests across all four insertion paths, and browser frozen/unfrozen/read-failure checks passed; existing requests preserved.

# Per diem Finance award handoff
- [x] Keep Admin approval, move awarding to V1 Action needed/HR payments and V2 Overview/Release Payments, and enforce active Finance authority in the secured award routine.
- [x] Nine eligibility tests and isolated browser Admin approval/Finance award/HR-only checks passed; all real requests and payments preserved.
- [ ] Signed-in live Finance award — external Supabase cannot mint a preview session; no live award or notification sent.

# Stop Onesmus's accumulating overdraft charges
- [x] Paused future daily overdraft interest and penalties only on Onesmus's verified account, preserved posted charges and normal loan repayments, and recorded the owner-authorized change; account and audit read-back confirmed.

# Treasury user statements
- [x] Embed the full employee statement workspace in Treasury and open the selected employee from wallet profiles without changing statement calculations or access rules.

# Historical loan-interest correction
- [x] Audited every repayment credited to Invest & Earn and calculated its interest portion from saved loan terms, including discounted early payoff.
- [x] Moved verified historical loan interest of UGX 75,101 to Profits with unique audit references and replay protection.
- [x] Corrected a separate UGX 12,666 investment-interest charge and reconciled Invest & Earn to active investor principal adjusted for recorded net lending.

# Christmas wallet gifts — 2026
- [x] Prepare one-time wallet gifts available from 18 December 2026, based on management-reviewed full-year 2026 performance; proportional to score, capped at UGX 200,000 per employee.
- [x] Connect reviewed awards, Admin/Finance approval, atomic General Account-funded wallet credit, once-only claims and gift-box display in Work Tasks → Christmas Gifts; no real credits or notifications issued.
- [x] Six score/date tests and rollback-only approval, General funding and replay checks pass.
- [x] Isolated desktop, mobile and small-phone checks passed: gifts remain locked before 18 December, one claim reads back the saved test credit, reclaim is disabled, and Admin 75% preview shows UGX 150,000 without runtime errors.
- [ ] Signed-in live gift flow — external Supabase cannot mint a preview session; real gifts do not open until 18 December and need actual management assessments.

# Roadmap — Microsoft 365

# Loyalty arrears reconciliation
- [x] Reconciled and credited the frozen UGX 86,975 across 537 accruals to 15 canonical employee wallets, with matching Loyalty Rewards Fund draws, exact accrual links, immutable receipts, audited authorization and replay protection; existing daily credits and routine settings unchanged. Today's separate UGX 2,000 remains outside the authorized snapshot.
- [x] Confirmed each employee's saved amount and earning period; all 15 emails and 15 BulkSMS messages accepted with saved logs after credit. Initial pre-dispatch 401 failures recovered only after no-outbound checks and a verified private worker connection; unknown delivery is never auto-resent.
- [x] Rollback-only full reconciliation, funding, suspension, replay, preservation and daily late-accrual checks passed; 11 notification/authentication tests and Deno checks passed. Worker drains in three-recipient chunks with no recurring polling.
- [ ] Signed-in employee wallet statement verification — external Supabase cannot mint a preview session; exact saved credits and Treasury draws were verified directly.

# Yo letter company contacts
- [x] Update Word/PDF letterhead with official company telephone 03931001626 and confirmed Director sign-off; retain signature, approved stamp and named individual contacts; visually check both outputs.

# Denis processing responsibilities
- [x] Assign Denis as an additional processor for per diem, salaries/payroll, lunch allowances and airtime requests; his existing active Administrator account and full permissions already cover these workflows, so no database or code change is needed. Existing Admin/Finance access and approval safeguards remain unchanged.

# Lunch submission approval
- [x] Show approved lunch lists in V2 Finance Overview/Release Payments and V1 Action needed, reusing the existing release workflow; preserve separate Finance release and add refresh/read-error handling.
- [x] Count Admin submission as the single approval and move Fauza's existing 7 December list to Finance without payment.
- [x] Rollback-only approval, audit, separation, replay and non-Admin checks passed; saved list verified pending_finance for 10 people, UGX 30,000, with no release; build clean.
- [ ] Signed-in lunch page verification — external Supabase cannot mint a preview session.
- [x] Make the Finance payment-method choice visible immediately and centred, with clear phone/wallet options; isolated browser checks confirmed immediate visibility, selection and no runtime errors. Signed-in Finance release remains unverified because external Supabase cannot mint a preview session.

# Reagan operational read-only reporting
- [x] Added the Operational Reports page (Store purchases, Inventory batches, Quality assessments; view/print only) and granted only that permission to Reagan, audited; existing data rules unchanged. Three access tests and build pass.
- [ ] Reagan confirms signed-in viewing and printing — agent cannot sign in as him.

# Google Maps sign-in locations
- [x] Added Google Maps over saved coordinates in IT Session Logs and the existing location viewer, with record selection, missing-location counts, Uganda times and read-error handling; new sign-in positions no longer change with later presence updates. Re-linked the existing Google Maps connection to sync its public browser configuration.
- [x] Eight coordinate/time/permission tests passed; today's saved records include coordinates for 28 of 29 sessions. Phone sign-in protection renders without overflow or runtime errors; build clean. No added background tracking, geocoding calls or access-rule changes.
- [x] Fixed blank maps caused by missing public browser settings by re-linking the managed Google Maps connection; both required VITE browser values are now configured and the build is clean.
- [ ] Verify signed-in Session Logs and live Google Maps on an authorized published origin — live Google Maps checks are unsupported in the sandbox.

# WhatsApp provider choice
- [x] Kept Yoola WhatsApp first for withdrawal codes with Yoola SMS/email fallback; stopped company-number onboarding, refreshed twofa-verification after unlinking the unused Meta test connection, and passed all eight existing no-send delivery tests. No new message or withdrawal executed.

# Stuck location check
- [x] Reproduced the unanswered phone geolocation request; added a six-second fallback with cleanup and preserved explicit denial, including late denial. Three tests and phone browser checks passed without runtime errors.

# Remote-work reporting
- [x] Added daily report access and reminders for active staff, required completed work/outcomes/blockers/next steps on new daily submissions with server validation; monthly and historical reports preserved.
- [x] Deployed per-person saved sign-in/activity/written work summaries in the existing 8 PM management email, with one Operations copy; no new scheduled job, messages or payments executed.
- [x] Seven report/date/leave/suspension tests passed; service-only summary permissions verified and builds clean.
- [ ] Verify no-send live summary and signed-in staff submission — external Supabase cannot mint a session; trusted no-send preview approval was cancelled when the stuck-screen message arrived. Email delivery remains unverified.

# Mobile approvals companion
- [x] Step 1 (Admin stage of general approval requests): shared server decision decide_admin_approval; 10 rollback-only rule checks pass (Admin first, Finance last, no self/duplicate approval, second Admin above threshold, row lock, version and idempotency, audit).
- [x] Step 1b: web Approvals Admin decisions for general requests now use it.
- [x] Step 1c: deletion requests (decide_deletion_request) and Finance final approve/reject (decide_finance_approval) moved to shared server checks; 15 rollback-only checks passed. Old withdrawal_requests list (nothing pending since April) can no longer be decided from the browser.
- [ ] Step 1d: Finance payout retry and the legacy WithdrawalRequestsManager writes still run in the browser.
- [ ] Steps 2-5: push, phone app screens, deep links, signed Android APK, iOS TestFlight — waiting on Firebase files, Android signing key, Apple Developer enrollment and a Mac build.

# December Yo airtime retry
- [x] Confirm the saved batch still has 17 selected failed recipients totaling UGX 210,000, six unticked recipients and no accepted/paid records.
- [ ] Run a Yo balance preflight, retry only the failed selected recipients and report each saved result — waiting for confirmation that Yo has enabled PKI or IP access; no payout sent.

# USSD callback restoration
- [x] Reproduce the USSD callout failure without a payment; no USSD requests or advance payouts were recorded today.
- [x] Identify the missing USSD callback access code; existing signed callback protection remains enabled.
- [x] Store a new callback access code; the secure pairing form was dismissed, so the value has not been paired with Yo.
- [ ] Have Yo add the identical shared code to the USSD callout URL and update our saved code if Yo supplies its own, then run a safe customer-lookup test — blocked on Yo callback settings; no payment or customer balance changed.

# Detailed vendor accounts
- [x] Organise saved requests and payments with dates, items, amounts and approval details.
- [x] Add account-wide filters, matching totals and statement printing through the shared verification footer.
- [x] Eight tests passed; isolated phone/tablet/desktop filters, detail dialogs and pagination passed; PDF checks include all 61 records or only filtered records. Build clean; no payments changed.
- [ ] Verify signed-in vendor history and printed issuance — blocked: external Supabase cannot mint a preview session.

# Coffee pricing calculation trails
- [x] Add live formulas and multiplication factors to market and Quality/Admin pricing, plus saved market-calculation details without changing prices.
- [x] Thirty-eight pricing/trail/rejection tests passed; isolated tablet/phone trail controls and live input updates passed without overflow or runtime errors; build clean.
- [ ] Verify signed-in pricing and saved-history popup with real records — blocked: external Supabase preview session unavailable.

# Patricia salary tracker
- [x] Add automatically refreshed 12-month cooking-salary history with paid, outstanding and unconfirmed totals; never close a month on approval alone. Seventeen amount/calendar tests pass; older unconfirmed cooking payments remain review-only.
- [x] Record Fauza’s confirmed UGX 50,000 November waiver separately from payments, with one audit record and database cap protection. November has UGX 100,000 salary paid, UGX 50,000 waived and UGX 50,000 due; closure waits for the pending payment. Rollback-only waiver tests pass; no money sent.
- [x] Keep linked salary in its request month when paid later, preventing a November request being counted again in December.
- [x] Fetch saved Patricia vendor cooking requests and older payments; November shows UGX 100,000 salary paid and UGX 100,000 outstanding, with the UGX 50,000 pending salary and charges separate. Nine tests and live-source database checks passed; older unconfirmed splits remain review-only.
- [x] Add staff-restricted record-only salary instalments with a UGX 200,000 monthly cap and UGX 50,000 entries.
- [x] Add shared HR salary tracker with paid/outstanding totals and saved receipt references; no payment processing or historical backfill.
- [x] Four amount/calendar tests and rollback-only database cap, duplicate, access and immutable-trail checks passed; no test entries retained.
- [ ] Verify signed-in Patricia salary recording UI — blocked: external Supabase cannot mint a preview session.

# Timothy Finance withdrawal
- [x] Confirm the UGX 70,000 transfer failed at GosentePay; atomically restore UGX 72,200 with an audit trail.
- [x] Add provider-confirmed withdrawal recovery to the existing payout checker; 17 tests and both function checks passed.
- [x] Verify Timothy’s UGX 72,200 wallet restoration, one audit record and retained approvals; deploy the corrected payout checker.
- [ ] Verify signed-in Finance retry screen — blocked: user-managed Supabase cannot mint a preview session; no replacement payout sent.

# Navigation action counts
- [x] Add shared saved awaiting-action counts to desktop, mobile/tablet and V2 menus.
- [x] Eight count-rule tests passed; build clean and signed-out tablet/phone pages checked without runtime errors.
- [ ] Verify signed-in navigation counts — blocked: external Supabase preview session unavailable.

# Meal-plan correction handoff
- [x] Return failed automatic checks to Procurement with reasons and email, retaining Finance release.
- [x] Recheck corrected plans under existing Admin approval; protect edits against payment races and partial payments.
- [x] Track returns, revisions, notifications and payment outcomes; 32 tests and rollback-only decision-order checks passed.
- [ ] Verify signed-in correction and Finance flows — blocked: external Supabase preview session unavailable.

- [x] Teams meetings: start/schedule + SMS to chosen staff
- [x] Staff: last sign-in column (needs AuditLog.Read.All)
- [x] Devices: new-this-week alert + not seen 3+ weeks filter
- [x] Security tab: risky accounts + unusual sign-ins (needs AuditLog.Read.All, IdentityRiskyUser.Read.All)
- [x] Create/disable Microsoft account — Accounts tab, admin confirms (needs User.ReadWrite.All)
- [ ] Reset staff Microsoft password — waiting on owner confirmation (high impact)
- [ ] Microsoft sign-in button built, hidden until owner enables Azure provider in Supabase Auth
- [ ] Mail delivery reports (message trace not in Graph; Exchange admin only) — blocked
- [x] Official notices from Fauzakusa@greatpearlcoffee.com — Notices tab (needs Mail.Send)
- [x] Copy signed documents to SharePoint — Documents tab (needs Sites.ReadWrite.All)

# Salary Finance handoff
- [x] Route HR-approved salary payments to Finance without early wallet credits or emails.
- [x] Add individual Finance wallet release in V1/V2 with atomic duplicate/funding protection.
- [x] Test approval/payment boundaries and email queue timing using rolled-back payments; deploy and verify clean builds.
- [ ] Verify signed-in HR approval and Finance release screens — blocked: external Supabase cannot mint a preview session; no live salaries or emails sent.

# Daily finance PDF (completed)
- [x] Put recorded withdrawal/payment/meal/provider totals, external outflow, investment and profit figures first; ten tests passed, saved snapshot classifications checked and summary PDF inspected. Deployed; previously issued PDFs preserved. Profit journals are empty, so business gross/net profit is shown as not recorded.
- [x] Generate a saved finance snapshot with treasury account actions and payment status.
- [x] Schedule one report daily at 8 PM Uganda time to Fauza's admin email.
- [x] Inspect all six PDF pages, correct rejected balances in pending lists, and pass six timing/accounting tests.
- [x] Send the November 25 test email: noreply service accepted and queued it; inbox delivery is not confirmed. Private PDF link used because the existing sender has no attachment support.

# Security fixes (selected findings)

- [x] Review only the 52 selected findings and group them by affected code.
- [x] Preserve custom supplier/support replies for assigned staff and administrators.
- [x] Preserve external meal/support recipients with saved details and independent approval.
- [x] Apply selected access-control, payment, messaging, and input-validation fixes; revoke all legacy payslip links.
- [x] Add and run focused security tests: 16 Deno tests, 75 browser-independent tests, and rollback-only database checks.
- [x] Deploy affected edge functions and apply required database migrations.
- [x] Verify build and signed-out desktop/mobile payslip access; update verified selected findings only.
- [ ] Verify signed-in payment approval, assigned replies and payslip downloads — blocked: external Supabase cannot mint a preview session.
- [ ] Complete independent self-benefit approval for airtime batches (lov_finding_d8358fe31f23b951) — recipient/amount checks applied; real administrator workflow requires signed-in verification.
- [ ] Identify owners of three preserved historical payslips — blocked: unmatched employee identities; administrator-only recovery retained.
- [x] Report selected fixes and remaining verification limits; leave unrelated findings unchanged.

# Yo PKI server-side payout request
- [x] Created and visually verified the branded signed PDF asking Yo to enable PKI authentication; delivered a simple, precise v4 whose stamp date uses the supplied stamp’s sampled blue ink, subtle ink variation and border-aligned counter-clockwise angle, without a white replacement box; no payout or provider configuration change.
- [x] Preserved the approved v4 stamp texture and placement, changed only its date to red, visually verified the one-page v5 and close-up with no clipping or layout issues, and saved the approved format preference.
- [ ] When Yo replies, validate the supplied instructions and files, store private material only as protected secrets, implement signing across all Yo request paths, and test in sandbox or with non-payment calls before any live payout.

# GosentePay funding wait
- [x] Alert below UGX 30,000; automatic withdrawals short only on GosentePay wait up to 12h, paid when funded, else cancelled; that person blocked from new withdrawals while waiting. Tests pass; deployed; safe no-payout run OK.
- [ ] Not live-tested with a real waiting withdrawal (no real money sent).

# Weekly personal performance reports
- [x] Built individual weekly summaries with transparent scores up to 100%, written achievements, task outcomes, blockers and next steps; leave, holidays, pre-employment days and unavailable evidence excluded. Work Tasks has an administrator-only Weekly Performance tab and durable review-only drafts.
- [x] Passed 15 scoring tests and phone/tablet report visual checks; deployed trusted no-send preview generated 24 real staff reports for 30 Nov–6 Dec, HTTP 200, zero messages and zero saved drafts. No new security findings; existing unrelated findings unchanged.
- [ ] Signed-in administrator preview/save/read-back — unavailable because this user-managed Supabase project cannot mint a test sign-in.
- [ ] Staff email delivery and scheduling — held for owner review of the reports and scoring; review-only was confirmed, so no sending controls or scheduled messages are enabled.

# Finance V1 professional shift workspace
- [x] Confirm the full shift workspace: prioritized real work, quick tools and completed-today progress.
- [x] Redesign the Finance V1 header, summary cards, navigation and section layout without changing approval or payment rules.
- [x] Add and verify the oldest-first saved-request queue, waiting-work totals and quick tools on desktop and mobile.
- [x] Make a Quality-style selectable dashboard the default view, with live count cards for approvals, coffee, HR and salaries, vendors, withdrawals, expenses, cash deposits and supplier accounts.
- [x] Verify distinct and combined counts, workspace destinations and desktop/phone layouts with synthetic records; build passed and no real payment was attempted.
- [x] Keep every dashboard card visible as a non-link selector, highlight the selection and verify its matching real items or tools render below on desktop and phone; all thirteen selectors passed with synthetic records.
- [ ] Signed-in Finance verification with live records — blocked: external Supabase cannot mint a preview session; no live approval or payment was attempted.

- [x] Missed overdraft charges collected 19 Dec 2026 on Fauza's say: access fees UGX 4,698 (OD-FEE-WD-*), daily charges UGX 211,843 at 1.2% then 10% (OD-CATCHUP-*). Older below-zero routes without an access fee (send money to Jun, instant withdrawals to Oct, one admin cashout, one bank withdrawal) not charged — awaiting her say.

- [x] Phone app: Departments menu (permission-filtered, opens website screens inside the app).
- [x] Phone app: Store screen (today's total, saved deliveries, search) — view only.
- [x] Phone app Store: record a new delivery (coffee type, supplier, today or yesterday, kilograms, bags, sample question with the supplier's sampling order, batch number shown during entry); same checks as the website. Rule tests pass; tried in the phone preview with practice records only.
- [ ] Phone app Store: a real delivery recorded with a real Store sign-in — owner or Store staff to try; not possible from here.
- [x] Phone app Store: sampling orders — list (waiting, today, last 7 days) and create (type, supplier, sampled by, optional moisture and notes) with the website's similar-order warning; the lab is told through the existing notification service. Rule tests pass; tried in the phone preview with practice records only.
- [ ] Phone app sampling orders with a real Store sign-in (real order number, real lab email and pickup text) — owner or Store staff to try; not possible from here.
- [ ] Phone app sampling orders: printing the order with its QR code and choosing a different time to the lab — still on the website; owner to say if the phone needs them.
- [ ] Phone app Store: clearance forms from the phone; then the next department.

## Phone app: pages Fauza listed on 21 Dec (dashboard, sampling orders, approvals, sales and marketing, lunch allowances, trade)
- [x] Sampling Orders and Approvals in the Departments menu now open their phone screens (they opened the website before).
- [x] Trade: set the day's buying prices on the phone (station prices, quality basis, international figures, text-suppliers choice), sent for approval through the website's own request and email. Rule tests pass; tried in the phone preview with practice answers only, so no real prices were sent.
- [x] Buying-price reminders on the phone (08:00, 11:00 for today; 19:15 for tomorrow), shown on the home screen and lock screen also while the app is closed, skipping a day whose prices are in. Not tried on a real phone.
- [x] Departments menu lists only pages with a phone screen, plus Lunch Allowances, which still opens the website.
- [x] Dashboard phone screen: bought today against yesterday, the earlier six days, this month against last month, from saved Store deliveries (view only). Rule tests pass; tried in the phone preview with practice figures only. Revenue left out: the cash records hold no income entries, so the website's Today's Revenue card always reads zero — owner to say where income should come from.
- [x] Sales & Marketing phone screen: the month's kilograms and value sold against last month, saved sales with search, customers with their sales, and adding a customer. Rule tests pass; tried in the phone preview with practice records only.
- [x] Sales & Marketing on the phone: record a sale (today or yesterday, saved customer, coffee in stock, kilograms within stock, price, truck, driver; checked on a review step; the database takes the coffee off stock with the save). Rule tests pass; tried in the phone preview with practice answers only — no real sale was saved.
- [ ] A real sale recorded from the phone with a Sales sign-in — owner or Sales staff to try; not possible from here.
- [ ] Sales on the phone: delivery-note printing, the GRN file, older sale dates, contracts and campaigns stay on the website.
- [ ] Lunch Allowances phone screen (Admin marks, Finance releases) — not built yet.
- [ ] Approvals on the phone still leave out loans and edit requests (see below).
- [x] Phone Approvals: Finance approve-and-pay (GosentePay, Yo Payments or cash; withdrawals included; paper reference for cash requisitions, personal expenses and salary requests), paying approved requests still awaiting payment, and leave decisions. Rule and order tests pass; tried in the phone preview with practice requests only — no real approval or payment was made.
- [ ] A real approve-and-pay and a real leave decision from the phone with Finance and Admin sign-ins — owner to try; not possible from here (no testing on live money).
- [ ] Phone Approvals: loan requests (review, revision, payment) still on the website — next, then Lunch Allowances. Edit requests, prepayments, part payments, bank payment and handing a request to another approver stay on the website.
- [x] Loans in phone Approvals (Fauza, 21 Dec): administrators see loan requests with the amount going to the wallet, the repayments, guarantors and signed terms; approve (after confirming the amount) or reject with a reason. Approval saves the loan, its installments and the wallet credit together through a new saved routine, so a loan is never approved without its money or paid twice; the same guarantor, signed-terms and own-loan checks apply. 25 checks pass on a practice database, 30 rule and decision tests pass against stand-ins, and it was tried in the phone preview with practice requests only — no real loan was decided (none was waiting on 21 Dec).
- [ ] First real loan approval from the phone — an administrator to approve one after publishing and confirm the wallet credit and installments; not possible from here. Changing terms, counter offers and the signed agreement PDF stay on the website.

# Phone Treasury statements and vendor accounts (21 Dec 2026)
- [x] Treasury: staff statements (search staff, saved balance, money in and out, every transaction with older ones on request) and details of any chosen transaction or account movement.
- [x] Procurement: vendor accounts with totals, requests and outside payments, and details of any chosen record.
- [ ] First look with a real administrator and a real Procurement sign-in after publishing — not possible from here (practice records only).
- [ ] Still on the website: printing or emailing statements, date and type filters, adding a vendor, attaching a vendor to a request.

# Profile photos (21 Dec 2026)
- [x] Phone: photos in the chat list, conversations, the people picker and the home greeting; Settings lets each person take or choose a new photo.
- [x] Website Settings photo upload now saves for every staff member (it used a write only HR and administrators are allowed).
- [ ] First real photo change from a phone and from an ordinary staff sign-in on the website — not possible from here (practice records only; the phone camera cannot be tried in the preview).
- [ ] Photos on call screens and beside each message in group chats are not done yet.

- [x] Loan insurance: use the system's own score (higher = safer) for the risk cover fee; the written analysis only supplies reasons (Fauza, 22 Dec 2026)
- [x] Ben (Kamugisha Ben) loan 683b51ba: collected 10% insurance, UGX 25,000, wallet -> Loan Insurance Reserve

# Fingerprint sign-in and phone-only approvals (Fauza, 22 Dec 2026)
- [x] Phone: fingerprint or face sign-in offered with Skip after a password sign-in on an approved phone; button on the sign-in screen; on/off in Settings; confirms each approval. Rule tests pass; cannot be tried in the phone preview (no fingerprint there).
- [x] Website approve and release buttons (Admin Requests, Finance approvals and payments, withdrawals release, loan approval) send the request to the phone and stop; the phone opens the approval screen by itself. Tried in the phone preview with a practice request.
- [ ] First real fingerprint sign-in and first website-to-phone approval on a real phone — needs the app rebuilt and installed, and the website published; owner to try.
- [ ] Still approving on the website: buying prices, the older expense approval screens (ApprovalRequests, AdminExpenseRequestsManager), leave, per diem and other kinds the phone does not list.
- [ ] The website buttons are closed, but the saved approval checks themselves do not yet refuse a decision that did not come from the phone — offer to Fauza.

# Fast calls and locked phones (Fauza, 22 Dec 2026)
- [x] Placing and answering a call no longer wait for the connection details or for the closed-phone alert; the website no longer waits on its offline check. Rule tests pass; tried in the phone preview with a practice call.
- [x] A last-moment answer is connected instead of cut off at 30 seconds; an answered call that never connects closes after 25 seconds.
- [x] Calls from the website now ring closed and locked phones with the app's own call alert.
- [x] Settings in the app shows whether calls may open on the locked phone, with the way to allow it.
- [ ] Real calls between two phones, and to a locked phone — needs the website published and the app rebuilt and installed; owner to try. Two Android phones still have the older app without the locked-phone screen.

# Phone alerts, Notifications list and Settings in the app (Fauza, 24 Dec 2026)
- [x] Message alerts show the words and carry Reply; system notifications alert the phone and are listed in the app (home shortcut with the unread number, mark read). Rule tests pass; the list and marking read tried in the phone preview with practice records only.
- [x] Quality alerts: new delivery to assess and new sampling order to all Quality Control staff, assessment awaiting approval to the Heads of Quality. Not tried with a real record (live records must not be used for testing).
- [x] Own account settings in the app: change password, notification choices card. Tried in the phone preview with practice answers; no real password was changed. Name, position and department stay with HR.
- [ ] Alerts over other apps and Reply on a real Android phone — needs the website published and the app rebuilt and installed; could not be tried from here. No Quality staff member has the new app installed yet (24 Dec).
- [x] System Settings in the app (Fauza, 24 Dec: "all settings to work on the app"), first group: automatic actions, Sunday withdrawals, loyalty on/off, overdraft rules, loan policy, payment providers and fees, report reminders, TV display, security policy, scheduled downtime (all changeable, with a review step), and message checks, audit history and payout status (view-only). Deletion requests open Approvals; the three permission lists open User accounts. Rule and save tests pass against a stand-in database; tried in the phone preview with practice answers only — no real setting was changed.
- [ ] System Settings still opening the website: wallet operations, freeze or unfreeze wallets, employee suspensions, staff roles, GRN input access, permission change approvals, problems and safe recovery, messaging providers and tests, backups, data archives, budget management, staff communications, payroll, staff records, company forms. Each needs its own phone screen; next in that order unless Fauza names another.
- [ ] Within the controls now in the app, still on the website: adding or removing a GosentePay fee limit, trusted devices, fingerprints and allowed networks.
- [ ] First real setting changed from a phone by an administrator — after publishing and rebuilding the app; not possible from here.
- [x] Chat details on the phone (Fauza, 25 Dec): tapping the name at the top of a chat opens Contact info / Group info with last seen, position, Voice, Video, Search, media and files, Mute this chat and Clear chat (for oneself only). Rule tests pass; tried in the phone preview with practice chats only — nothing real was muted or cleared.
- [x] Admin loan tracker on the phone (Fauza, 25 Dec): active loans with what is owed and late, repayments due next and repayments made; on a loan an administrator can ask for a repayment from the borrower's wallet (taken only when the borrower approves in the app, with their vault PIN; lapses after 24 hours), send a mobile-money payment prompt to the borrower's phone, and the Super Admin can waive a penalty with a reason. Rule tests pass; tried in the phone preview with practice loans only — no real request, prompt or waiver was made.
- [ ] First real use of the loan tracker after publishing and a new app build: one wallet request approved by a borrower, one phone collection, one waiver — not possible from here (live loans and real money must not be used for testing).
- [x] Call texts (Fauza, 25 Dec): an incoming-call text when the colleague is away from the app, a missed-call text when they are signed in nowhere or did not answer in the open app; one text per call. Rule tests pass; no real text was sent.
- [ ] First real call text — Fauza or a colleague to call someone who is not in the app after publishing and confirm the text arrives.
- [x] Phone Wallet operations (Fauza, 25 Dec): administrators credit, debit, transfer or withdraw from a staff wallet, approve, reject or enter the owner's code, through the website's own service. Rule tests pass; tried in the phone preview with practice records only, so no real money moved.
- [ ] First real wallet operation from the phone, after publishing and a new app build; Finance's release of approved operations stays on the website.

# YEDA Payments Gateway for Yo, sandbox build (Fauza, 23 Dec 2026)
- [x] Standalone gateway in `yeda-payments-gateway/` (payout, status lookup, balance only), stand-in for Yo, deployment files, switched-off adapter, documents. 90 gateway tests and 6 adapter tests pass; run end to end on this machine only.
- [ ] Fauza's review of the draft. Not to be merged, deployed or connected before she says so.
- [ ] Waits on YEDA: confirm the Droplet (owner, address, access, workload), a host name, a server administrator.
- [ ] Waits on Yo: current API specification and the open items in docs/YO_API_CONTRACT.md (reference tag, provider codes, signed-payout option, status values), sandbox account, allowlisting process.
- [ ] Not tried: Docker image, systemd unit and firewall on a real server; any request to Yo.
- [ ] Offer to Fauza: today's release treats a lost Yo reply as "refused" and returns the money (disburse-approval-request); to be checked across the other Yo payout functions.

# TikTok festive greeting (Fauza, 26 Dec 2026)
- [x] Animated thank-you and New Year greeting for TikTok made (Files: great_agro_new_year_greeting.mp4); checked from still frames only. Fauza posts it herself.

# ZengaPay as a backup payment provider (Fauza, 26 Dec 2026)
- [ ] Fauza has a live ZengaPay account; the key she saved is the live one (practice site refused it) and she closed the form to replace it; waits on the practice (test) key so the route can be tried without real money. Switching is automatic on a clear refusal only; unclear payments wait and are never resent. Nothing built yet.
- [ ] Then: ZengaPay route on the payment server (fixed address 107.170.24.204), tried in ZengaPay's practice mode only, before any live use.

# Phone app: all approvals, part payments, search and announcements (Fauza, 26 Dec)
- [x] Approvals list shows provider and meal requests (Admin and Finance) and admin withdrawals waiting for Finance; Pay part and Pay balance from Approvals and the Payment Tracker; Finance may type or change the number, recorded with their name (payment services changed and deployed; a paper meal form keeps its number); Procurement clears requests that need a vendor account; universal search with its AI on the home screen and Dashboard; announcements from Notifications. Rule tests pass; tried in the phone preview with practice answers only, so no real payment, text or announcement was made.
- [ ] First real use of each (a part payment, a changed number, a vendor clearance, a search, an announcement) by real Finance, Procurement and Admin sign-ins after publishing and a new app build — not possible from here.
- [ ] On the phone a provider request is approved by an administrator at its saved amount with no withdraw charge; changing the amount or adding a charge stays on the website.

# Fauza, 26 Dec 2026: sign-in, HR and balance changes
- [x] Balance check free everywhere (the 200 removed in the database); phone shows only the 3 newest transactions.
- [x] Phone: download a statement as a PDF at UGX 500 per page, price shown first, vault open. Tried with practice answers; no real statement was bought.
- [x] Phone sign-in screen: View today's prices; phone Dashboard shows the buying prices. Tried against the saved prices.
- [x] Phone password reset: code to the saved phone, new password works only after an administrator approves (Password resets, in IT and HR). Tried with a made-up email and practice answers; no real code was sent and no real password changed.
- [x] Phone HR: an administrator creates a new user (own or system-made password); Create credentials for a job applicant on the phone and on the website's Job Applications. Details go by email, with a text asking to check email. Practice answers only; no real account was created.
- [x] First sign-in on website and phone asks personal, contact, education, bank and mobile money details; an administrator reviews on the phone (HR → New staff details).
- [x] After approval: guided lessons in the person's own account, on phone and website.
- [ ] First real use after publishing and a new app build: one reset, one new user, one applicant sign-in, one statement — not possible from here (no test sign-in; live accounts and money must not be used for testing).
- [ ] Reviewing new staff details and approving password resets on the website (today both are done on the phone) — waits on Fauza asking for it.
- [ ] The website's own "forgot password" still emails a reset link without administrator approval — waits on Fauza's choice.

# Payment API for Yo (own server, 107.170.24.204)
- [x] Yo confirmed the address is whitelisted (Fauza, 28 Dec 2026); commands for the first check written and saved in Files.
- [x] First real check done 28 Dec 2026: Yo answered the balance read from the server; payouts still off.
- [x] Finance's Yo releases (approval requests and withdrawals) can go through the server; built and tested with practice answers, switched off.
- [x] Switched on 28 Dec 2026: server CONNECTED and YO_GATEWAY_ENABLED=true.
- [x] First release through the server reached Yo (28 Dec 2026); Yo refused it for low Airtel balance, nothing deducted.
- [x] First successful Yo payout through the server: UGX 20,000 to the number ending 681 at 19:10 UTC 28 Dec 2026 (operation AWO-21a299f3 recorded completed; NOT confirmed on Yo: Yo still reported MTN money 207,956 / total 474,966 at 20:05 and 20:43 UTC, unchanged. The 21,790 fall was the system's own pool figure. Waits on Fauza saying whether 0778 536 681 received it.)
- [x] All Yo payout paths (web, phone, USSD advance and refund) go through the server; unclear answers are kept and alerted, never refunded or resent (28 Dec 2026).
- [x] Airtime and collection prompts added to the server and the live side, tested with practice answers only (28 Dec 2026); live side keeps the direct call until the server is updated.
- [x] Server update for airtime and collections ran 28 Dec 2026 ~20:43 UTC: RESULT UPDATED; both new routes answer 401 from outside.
- [ ] After the update: resend the December airtime batch and confirm one airtime and one collection really go through — waits on her.
- [ ] Instant withdrawals at or above the GosentePay routing amount still call Yo directly and will be refused for the address — waits on Fauza's go-ahead to move them.
- [ ] USSD menu callback address with the new code — waits on Yo support.
- [ ] Status lookup, then one small payout she chooses, then connecting the live system — each waits on her say-so.
- [x] 29 Dec 2026: phone deliveries and sales take any past day; business loan asked for on the phone with two guarantors; loan evaluation eased (smaller offer instead of refusal for a weak guarantor record). Checked in the phone preview with practice answers and by rule tests; no real evaluation was run after the change, and the phone needs a new app build.

# Phone app requests of 31 Dec 2026 (Fauza)
- [x] (built 2 Jan 2027; phone screens typechecked only, never used with a real request; needs a new app build) Withdrawal approved/paid at a lower amount: Admin or Finance picks Full, Half or Other on the phone request screen; the rest stays in the wallet.
- [x] (built 2 Jan 2027; rules tested, screen unseen with a real sign-in; needs a new app build) Approval tracker tab on the phone Approvals page; a request waiting for a second Admin no longer shows for the Admin who gave the first approval.
- [x] (database, live since 31 Dec 2026) "Borrowed money invested?" alert only when something is still owed.
- [x] (built 2 Jan 2027; cannot be tried in Quick view, needs a real phone and a new app build) Confirm own withdrawal with fingerprint/face inside the PIN-opened vault; code when the phone cannot, or by "Use a code instead".
- [x] (built 2 Jan 2027; needs a new app build) Clear one or all notifications on the phone.
- [ ] Publish, then a new app build, then first real use of each of the five by Fauza — waits on her.
- [x] Published the wallet statement history (PR #3) on 2 Jan 2027 after refreshing the phone contract (only helper-file fingerprints had changed) and fixing two statement type errors; the compatibility check then stopped nothing. Live check of the statement with a real sign-in still to do.
- [x] Nightly treasury reconciliation at 12 am (2 Jan 2027): built into the hourly treasury service; first real run is the coming midnight.
- [x] Treasury Reconciliation tab: "Failed withdrawals to fix" list where an administrator returns a provider-confirmed failed withdrawal before midnight (2 Jan 2027). Not yet seen with a real stuck withdrawal.

# Operations tools and finance switch (Fauza, 2 Jan 2027)
- [x] (built 2 Jan 2027, not yet used by a signed-in Super Admin) Treasury: "What makes up the difference" list with cash-payout source (bank money / office cash) and undo for a funding entry that was not new money; clearer Fund account question.
- [x] (2 Jan 2027; rules tested, no real cash payout made) Cash payouts: the website release window and the phone approval screen ask bank money or office cash when Finance pays in cash; bank money reduces Cash at Bank at once for a wallet withdrawal. Other cash releases (provider requests, wallet operations, admin cash withdrawals) and phones on the old app build still go to the Treasury difference list.
- [x] (2 Jan 2027; sign-in page checked in a browser, Settings control not opened with a real sign-in) Settings > Seasonal greeting: occasion, words, first and last day, celebration on or off. Website only; the phone sign-in screen has no greeting.
- [x] (2 Jan 2027; wording rules tested, no notice sent and not opened with a real sign-in) Settings > Staff notices: six standard notices with blanks, own saved notices, all staff / departments / chosen people, one text each with the person's name, test to own phone.
- [x] (built and live 2 Jan 2027; rules tested, never yet seen with a real refused payout) Finance switch: a payout refused by GosentePay or Yo blocks all new withdrawal requests (staff see "try later") until it is paid; system retries only provider-confirmed refusals, waits for funding, 12-hour cancel stays; unclear answers are never resent.
- [x] (built and live 2 Jan 2027; no real Yo-routed withdrawal yet) Instant withdrawals routed by balances: GosentePay short -> Yo; system picks an administrator and texts them to approve on Yo Payments.
- [x] (2 Jan 2027; website tracker is new under the wallet buttons, phone needs no new build) Tracker on website and phone shows "sent to <name> for approval on Yo Payments".
- [ ] Remaining treasury difference of UGX 18,900 from before mid-December 2026: not itemised.
- [ ] A payment declined on Yo Payments after it was accepted is only marked "being confirmed"; returning the wallet money for it is not automatic - waits on Fauza's decision.
- [x] Yo approval texts go only to Kelvis Fauza, Musema Wyclif and Bwambale Denis (2 Jan 2027).

# Contact us live chat on the sign-in screens (Fauza, 2 Jan 2027)
- [x] Website sign-in page and phone sign-in screen: name and email, five quick questions, live chat; shared Contact Chats inbox for administrators with reply and close; administrators get an in-system notification. Tried with a practice conversation (removed afterwards) and on the website sign-in page.
- [ ] First real chat (which notifies the five administrators' phones), the inbox as a signed-in administrator, and the phone screen on a real phone - not tried from here.
- [ ] Phone Contact us needs the website published and a new app build.
- [ ] Replying to contact chats from a phone-made screen (today the phone menu opens the website inbox) - waits on Fauza asking for it.

## Phone app offline working (asked 2 Jan 2027)
- [x] Store deliveries saved offline and sent when the connection returns
- [x] Quality assessments saved offline and sent later
- [x] Sales entries saved offline and sent later
- [x] Last loaded prices, deliveries and stock viewable offline

## Phone offline, second round (asked 2 Jan 2027)
- [x] Offline: milling records and new milling customer
- [x] Offline: sampling orders and dispatch notes
- [x] Offline: supplier and sales customer lists viewable
- [x] Offline: leave requests (the phone has no staff problem-report form; offered to Fauza as a new form)
- [x] Phone list of entries made offline: sent, waiting or refused, with time
- [x] Administrators see which staff and phone still hold unsent entries
