// The rules for a staff member's own salary advance, as the website's Loans page applies them.

export const ADVANCE_MAXIMUM = 100_000;
/** Access fee taken from the wallet when an advance is approved. */
export const ADVANCE_FEE_RATE = 0.04;
export const ADVANCE_REPAY_MINIMUM = 500;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

export const advanceFee = (amount: number) => Math.round(amount * ADVANCE_FEE_RATE);

/** Why an advance cannot be requested, or null: one at a time, up to UGX 100,000, with a reason. */
export function advanceRequestProblem(amount: number, reason: string, state: { hasActive: boolean; hasPending: boolean }): string | null {
  if (state.hasActive) return "You already have an active salary advance. Clear it before requesting another.";
  if (state.hasPending) return "A salary advance request is already waiting for approval.";
  if (!Number.isInteger(amount) || amount <= 0) return "Enter the amount in whole shillings.";
  if (amount > ADVANCE_MAXIMUM) return `Maximum salary advance is ${money(ADVANCE_MAXIMUM)}.`;
  if (!reason.trim()) return "Briefly say why you need the advance.";
  return null;
}

/** Why a repayment from the wallet cannot be made, or null. The phone repays from the wallet's own money only. */
export function advanceRepayProblem(amount: number, owed: number, walletBalance: number): string | null {
  if (!Number.isInteger(amount) || amount < ADVANCE_REPAY_MINIMUM) return `Minimum amount is ${money(ADVANCE_REPAY_MINIMUM)}.`;
  if (amount > owed) return `You owe ${money(owed)}, so that is the most you can pay.`;
  if (amount > Math.max(0, walletBalance)) return `Your wallet has ${money(Math.max(0, walletBalance))}. Paying with overdraft is done on the website.`;
  return null;
}
