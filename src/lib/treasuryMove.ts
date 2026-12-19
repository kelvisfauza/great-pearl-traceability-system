// What the phone checks before asking the treasury routines to fund an account or move money between accounts.
// The routines themselves (treasury_fund_account, treasury_move_funds) decide who may do it and whether funds allow.
export type TreasuryAccountLite = { code: string; kind: string; balance: number; name: string };

/** Accounts that can be funded or moved between: not the staff wallets liability and not Cash at Bank. */
export const fundableAccounts = <T extends { code: string; kind: string }>(accounts: T[]): T[] =>
  accounts.filter((account) => account.code !== "user_wallets" && account.kind !== "holding");

export const FUND_CHANNELS = ["yo_payments", "gosente", "cash", "bank"] as const;

const amountProblem = (amount: number) =>
  !Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount) ? "Enter the amount in whole shillings." : null;

export function fundProblem(entry: { account: string; amount: number }, accounts: TreasuryAccountLite[]): string | null {
  if (!fundableAccounts(accounts).some((account) => account.code === entry.account)) return "Choose the account to fund.";
  return amountProblem(entry.amount);
}

export function moveProblem(entry: { from: string; to: string; amount: number }, accounts: TreasuryAccountLite[]): string | null {
  const allowed = fundableAccounts(accounts);
  const from = allowed.find((account) => account.code === entry.from);
  if (!from) return "Choose the account the money leaves.";
  if (!allowed.some((account) => account.code === entry.to)) return "Choose the account the money goes to.";
  if (entry.from === entry.to) return "Choose two different accounts.";
  const problem = amountProblem(entry.amount);
  if (problem) return problem;
  if (entry.amount > from.balance) return `${from.name} holds only UGX ${Math.floor(from.balance).toLocaleString("en-US")}.`;
  return null;
}
