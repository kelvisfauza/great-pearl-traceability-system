// The rules for sending wallet money to a fellow employee, as the website's Send Money form and the saved
// transfer routine apply them. The routine stays the final word; these say the same thing before it is called.

export const SEND_MINIMUM = 500;
/** While withdrawals are paused, a transfer between employees is capped at this much (administrators exempt). */
export const PAUSED_SEND_CAP = 50_000;
/** Access fee on the part of a transfer taken from overdraft. */
export const OVERDRAFT_FEE_RATE = 0.0275;
/** With an active loan and no overdraft to fall back on, this much must stay in the wallet. */
const LOAN_RESERVE = 10_000;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

export interface SendPosition {
  balance: number;
  /** Money already promised to requests still in progress. */
  pending: number;
  /** The part of the wallet an administrator has locked. */
  locked: number;
  /** An active loan (as borrower or guarantor) with no overdraft backstop. */
  mustKeepReserve: boolean;
  /** Overdraft limit not yet used; zero when there is none, it is frozen, or it may not fund transfers. */
  overdraftLeft: number;
  overdraftOwed: number;
}

export interface SendQuote {
  fromWallet: number;
  fromOverdraft: number;
  /** The overdraft access fee, charged on top of the amount sent. */
  fee: number;
  /** What the overdraft would owe afterwards; equals what it owes now when no overdraft is used. */
  owedAfter: number;
  problem: string | null;
}

/** The wallet's own money that can be sent: the unlocked part. */
export const sendableOwn = (position: SendPosition) => Math.max(0, position.balance - Math.max(0, position.locked));

/** The most overdraft a transfer can draw so that the draw and its fee still fit the limit. */
export const sendableOverdraft = (position: SendPosition) =>
  position.balance < 0 ? 0 : Math.floor(Math.max(0, position.overdraftLeft) / (1 + OVERDRAFT_FEE_RATE));

/** How an amount would be paid for and why it cannot be sent, if it cannot. `cap` is the paused-mode limit or null. */
export function sendQuote(amount: number, position: SendPosition, cap: number | null): SendQuote {
  const own = sendableOwn(position);
  const fromOverdraft = Math.max(0, amount - own);
  const fee = Math.round(fromOverdraft * OVERDRAFT_FEE_RATE);
  const quote = {
    fromWallet: Math.min(amount, own),
    fromOverdraft,
    fee,
    owedAfter: position.overdraftOwed + fromOverdraft + fee,
  };
  const free = Math.max(0, position.balance - position.pending);
  let problem: string | null = null;
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) problem = "Enter the amount in whole shillings.";
  else if (amount < SEND_MINIMUM) problem = `Minimum transfer is ${money(SEND_MINIMUM)}.`;
  else if (cap !== null && amount > cap) problem = `Withdrawals are paused. While paused, transfers to fellow employees are capped at ${money(cap)}.`;
  else if (position.balance < 0) problem = `Your wallet is in overdraft (${money(-position.balance)}). Receive funds to clear it before sending.`;
  else if (fromOverdraft > 0 && position.overdraftLeft <= 0) problem = `Not enough in your wallet. You can send up to ${money(own)}.`;
  else if (fromOverdraft + fee > position.overdraftLeft)
    problem = `Your overdraft cannot cover the shortfall and its 2.75% fee. You can send up to ${money(own + sendableOverdraft(position))}.`;
  else if (amount > free + sendableOverdraft(position))
    problem = `${money(position.pending)} of your wallet is held for requests in progress. You can send up to ${money(free + sendableOverdraft(position))}.`;
  else if (fromOverdraft === 0 && position.mustKeepReserve && own - amount < LOAN_RESERVE)
    problem = `You have an active loan (as borrower or guarantor), so ${money(LOAN_RESERVE)} must stay in your wallet. You can send up to ${money(Math.max(0, own - LOAN_RESERVE))}.`;
  return { ...quote, problem };
}
