import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertWalletWithdrawalAllowed, walletWithdrawalRestriction } from './walletWithdrawalGuard.ts';
const client = (data: any, error: any = null) => ({ from: () => ({ select: () => ({ ilike: () => ({ single: async () => ({ data, error }) }) }) }) });
test('frozen wallets cannot request a withdrawal and receive the admin reason', async () => {
  await assert.rejects(assertWalletWithdrawalAllowed(client({wallet_frozen:true,wallet_frozen_reason:'Withdrawals disabled by administration.'}), 'staff@example.test'), /Your wallet is frozen.*Reason: Withdrawals disabled by administration/);
});
test('unfrozen wallets are allowed', async () => {
  await assert.doesNotReject(assertWalletWithdrawalAllowed(client({wallet_frozen:false,wallet_frozen_reason:null}), 'staff@example.test'));
});
test('failure to read current freeze status blocks submission', async () => {
  await assert.rejects(assertWalletWithdrawalAllowed(client(null, {message:'unavailable'}), 'staff@example.test'), /Unable to verify your wallet status/);
});
test('submit rechecks current status even when the dialog opened unfrozen', async () => {
  let frozen = false;
  const db = {from: () => ({select: () => ({ilike: () => ({single: async () => ({data:{wallet_frozen:frozen,wallet_frozen_reason:null},error:null})})})})};
  await assert.doesNotReject(assertWalletWithdrawalAllowed(db,'staff@example.test'));
  frozen = true;
  await assert.rejects(assertWalletWithdrawalAllowed(db,'staff@example.test'), /cannot submit withdrawal requests/);
});
test('a missing reason still explains how to lift the restriction', () => {
  assert.match(walletWithdrawalRestriction({wallet_frozen:true,wallet_frozen_reason:null})!, /until an administrator unfreezes it/);
  assert.equal(walletWithdrawalRestriction({wallet_frozen:false,wallet_frozen_reason:'old reason'}), null);
});
