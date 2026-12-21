// A staff wallet statement as Treasury reads it. The entry types and the airtime/data exclusion match the
// database's get_effective_wallet_balance and the website statement, so the three always agree.
import { transactionTitle } from "./staffHome";
import { getSpecificWithdrawalLabel } from "./transactionLabel";

export const WALLET_TYPES = [
  "LOYALTY_REWARD",
  "BONUS",
  "DEPOSIT",
  "WITHDRAWAL",
  "ADJUSTMENT",
  "REVERSAL",
  "MONTHLY_SALARY",
  "ADVANCE_RECOVERY",
  "LOAN_DISBURSEMENT",
  "LOAN_REPAYMENT",
  "LOAN_RECOVERY",
  "LOAN_RECOVERY_REVERSAL",
  "ADVANCE_RECOVERY_REVERSAL",
  "REFUND",
  "CREDIT",
  "HOST_MEETING_BONUS",
  "MEETING_ATTENDANCE_BONUS",
  "FEE",
  "WITHDRAW_FEE",
  "GOSENTE_FEE",
];

export const STATEMENT_PAGE = 100;
const DETAIL_MAX = 40;
const VALUE_MAX = 400;
const PRIVATE_KEY =
  /(password|passcode|secret|token|authorization|credential|api_key|(^|_)pin($|_)|otp)/i;

export interface LedgerEntry {
  id: string;
  created_at: string;
  entry_type: string;
  source_category: string | null;
  amount: number | string;
  reference: string | null;
  metadata: unknown;
}

export type Detail = { label: string; value: string };

export function savedMetadata(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      return savedMetadata(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** "payment_provider" reads "Payment provider". */
export function plainLabel(key: string): string {
  const words = key.replace(/_/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Airtime and data allowances go straight to the phone, so they are not wallet movements. */
export function isDirectAllowance(
  entry: Pick<LedgerEntry, "entry_type" | "metadata">,
): boolean {
  const kind = savedMetadata(entry.metadata)["allowance_type"];
  return (
    (kind === "airtime_allowance" || kind === "data_allowance") &&
    (entry.entry_type === "DEPOSIT" || entry.entry_type === "PAYOUT")
  );
}

const ugx = (amount: number) =>
  `UGX ${Math.round(amount).toLocaleString("en-US")}`;

/** The saved details of a record as label and value lines; anything that looks like a secret is left out. */
export function savedDetails(value: unknown, prefix = ""): Detail[] {
  const out: Detail[] = [];
  for (const [key, item] of Object.entries(savedMetadata(value))) {
    if (item == null || item === "" || PRIVATE_KEY.test(key)) continue;
    const label = prefix
      ? `${prefix}: ${plainLabel(key).toLowerCase()}`
      : plainLabel(key);
    if (Array.isArray(item)) {
      const simple = item
        .filter((part) => typeof part !== "object" || part === null)
        .map(String);
      if (simple.length > 0)
        out.push({ label, value: simple.join(", ").slice(0, VALUE_MAX) });
    } else if (typeof item === "object") out.push(...savedDetails(item, label));
    else
      out.push({
        label,
        value: (typeof item === "boolean"
          ? item
            ? "Yes"
            : "No"
          : String(item)
        ).slice(0, VALUE_MAX),
      });
    if (out.length >= DETAIL_MAX) break;
  }
  return out.slice(0, DETAIL_MAX);
}

/**
 * The statement of one wallet: every wallet movement oldest first gives the running balance, and the lines come
 * back newest first, `skip` lines in. Totals always cover the whole statement, not only the lines returned.
 */
export function walletStatement(
  entries: LedgerEntry[],
  skip = 0,
  page = STATEMENT_PAGE,
) {
  const seen = new Set<string>();
  const kept = entries
    .filter(
      (entry) =>
        !isDirectAllowance(entry) &&
        !seen.has(entry.id) &&
        Boolean(seen.add(entry.id)),
    )
    .sort(
      (a, b) =>
        a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
    );
  let moneyIn = 0;
  let moneyOut = 0;
  let running = 0;
  const lines = kept.map((entry) => {
    const amount = Number(entry.amount) || 0;
    if (amount >= 0) moneyIn += amount;
    else moneyOut += -amount;
    running += amount;
    return { entry, amount, balanceAfter: running };
  });
  const from = Math.max(0, Math.floor(skip));
  const shown = lines.reverse().slice(from, from + page);
  return {
    count: lines.length,
    moneyIn,
    moneyOut,
    more: from + shown.length < lines.length,
    lines: shown.map(({ entry, amount, balanceAfter }) => ({
      id: entry.id,
      at: new Date(entry.created_at).toISOString(),
      title: transactionTitle(entry),
      type: getSpecificWithdrawalLabel(entry) ?? plainLabel(entry.entry_type),
      moneyIn: amount >= 0,
      amount: Math.abs(amount),
      balanceAfter,
      reference: entry.reference || null,
      details: [
        {
          label: "Type",
          value:
            getSpecificWithdrawalLabel(entry) ?? plainLabel(entry.entry_type),
        },
        {
          label: "Source",
          value: entry.source_category
            ? plainLabel(entry.source_category)
            : "Not recorded",
        },
        { label: "Reference", value: entry.reference || "Not recorded" },
        { label: "Wallet balance after", value: ugx(balanceAfter) },
        { label: "Transaction number", value: entry.id },
        ...savedDetails(entry.metadata),
      ],
    })),
  };
}
