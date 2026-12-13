- Admin approval_requests decisions use decide_admin_approval so web and phone share one locked, audited rule set.
- Finance-stage approval_requests decisions use decide_finance_approval and deletion decisions use decide_deletion_request, so web and phone share one locked, audited rule set.
- Christmas gift previews never issue money directly: christmas_gift_action runs private row-locked, audited Admin/Finance/owner transitions; the ledger boundary permits only once-only General-funded claims, so cards show paid only after saved readback.

- Wallet withdrawal submission uses useWalletWithdrawalGuard for current status and assertWalletWithdrawalAllowed immediately before submission; saved-record insert triggers enforce freezes across approval, bank, instant and legacy paths so cached accounts cannot bypass restrictions.
