export interface LoyaltyReceipt {
  employee_name: string;
  amount: number | string;
  period_from: string;
  period_to: string;
  ledger_reference: string;
}

export function loyaltyMessage(receipt: LoyaltyReceipt): string {
  const amount = Number(receipt.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Invalid credited amount");
  const date = (iso: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error("Invalid earning period");
    return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kampala" });
  };
  return `Dear ${receipt.employee_name}, you have received UGX ${amount.toLocaleString("en-GB")} in loyalty rewards for the period from ${date(receipt.period_from)} to ${date(receipt.period_to)}. Open the system to see the credit in your wallet statement. Ref: ${receipt.ledger_reference}.`;
}

export function notificationOutcome(channel: "email" | "sms", data: Record<string, unknown> | null, error: unknown): "accepted" | "queued" | "failed" | "uncertain" | "skipped" {
  if (error) return "uncertain";
  if (!data) return "uncertain";
  if (data.skipped === true || data.blocked === true) return "skipped";
  if (channel === "sms" && data.queued_for_retry === true) return "queued";
  if (data.ok === false || data.success === false || (channel === "email" && data.email_status === "failed")) return "failed";
  if (channel === "email") return data.email_status === "sent" ? "accepted" : "uncertain";
  return data.success === true ? "accepted" : "uncertain";
}