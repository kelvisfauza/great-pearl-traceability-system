// The service charge the review step shows for an admin withdrawal. It mirrors src/lib/withdrawalServiceCharge.ts,
// which the wallet-operation service also follows; the service's own figure is what is charged.
export function walletOpCharge(kind: string, amount: number): number {
  if (kind !== "withdraw" || !Number.isFinite(amount) || amount < 500) return 0;
  if (amount <= 60_000) return 1_600;
  if (amount <= 500_000) return 2_200;
  if (amount <= 1_000_000) return 2_500;
  return 2_900;
}
