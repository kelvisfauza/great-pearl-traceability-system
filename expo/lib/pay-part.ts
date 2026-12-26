// What the part-payment screen is opened with, handed over in memory by Approvals or the Payment Tracker.
export interface PartToPay {
  ref: string;
  payee: string;
  title: string;
  total: number;
  paid: number;
  balance: number;
  /** "yo", "gosentepay", "cash", "bank" */
  methods: string[];
  /** The saved number a sent part goes to, when there is one to show. */
  phone: string | null;
  /** True when the payment has a saved number, even when it is not shown here. */
  hasSavedPhone: boolean;
  canChangePhone: boolean;
}

let picked: PartToPay | null = null;
export const pickPart = (part: PartToPay) => {
  picked = part;
};
export const pickedPart = () => picked;

export const PART_METHOD_WORDS: Record<string, string> = {
  yo: "Send by Yo",
  gosentepay: "Send by GosentePay",
  cash: "Cash handed over",
  bank: "Bank transfer made",
};
export const partSends = (method: string) => method === "yo" || method === "gosentepay";

/** The amount typed, as whole shillings; null when it is not a number. */
export function typedAmount(text: string): number | null {
  const digits = text.replace(/[,\s]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  return Number(digits);
}

/** Why the part cannot be sent as typed, or null. The server checks the same against the saved figures. */
export function partProblem(entry: { amountText: string; balance: number; method: string | null; phone: string; hasSavedPhone: boolean }): string | null {
  const amount = typedAmount(entry.amountText);
  if (amount === null || amount <= 0) return "Enter the amount in whole shillings.";
  if (amount > entry.balance) return "That is more than the balance left.";
  if (!entry.method) return "Choose how this part is paid.";
  if (partSends(entry.method)) {
    const digits = entry.phone.replace(/\D/g, "");
    if (!digits && !entry.hasSavedPhone) return "Enter the mobile money number to send this to.";
    if (digits && !/^(0\d{9}|256\d{9}|\d{9})$/.test(digits)) return "Enter a valid mobile money number.";
  }
  return null;
}
