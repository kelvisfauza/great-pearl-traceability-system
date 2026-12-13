export interface WalletFreezeStatus {
  wallet_frozen: boolean | null;
  wallet_frozen_reason: string | null;
}

export function walletWithdrawalRestriction(status: WalletFreezeStatus | null | undefined): string | null {
  if (!status?.wallet_frozen) return null;
  const reason = status.wallet_frozen_reason?.trim();
  return 'Your wallet is frozen. You cannot submit withdrawal requests until an administrator unfreezes it.'
    + (reason ? ` Reason: ${reason}` : '') + ' Please contact Administration.';
}

export async function readWalletFreezeStatus(client: any, email: string): Promise<WalletFreezeStatus> {
  if (!email) throw new Error('Unable to verify your wallet status. Please sign in again.');
  const { data, error } = await client.from('employees')
    .select('wallet_frozen, wallet_frozen_reason').ilike('email', email).single();
  if (error || !data) throw new Error('Unable to verify your wallet status. Please try again before requesting a withdrawal.');
  return data;
}

export async function assertWalletWithdrawalAllowed(client: any, email: string): Promise<void> {
  const restriction = walletWithdrawalRestriction(await readWalletFreezeStatus(client, email));
  if (restriction) throw new Error(restriction);
}
