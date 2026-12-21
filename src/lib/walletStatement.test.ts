import { describe, expect, it } from "vitest";

import { savedDetails, walletStatement, type LedgerEntry } from "./walletStatement";

const entry = (id: string, day: string, amount: number, extra: Partial<LedgerEntry> = {}): LedgerEntry => ({
  id,
  created_at: `2026-12-${day}T08:00:00Z`,
  entry_type: amount >= 0 ? "DEPOSIT" : "WITHDRAWAL",
  source_category: null,
  amount,
  reference: null,
  metadata: null,
  ...extra,
});

describe("walletStatement", () => {
  const entries = [entry("c", "03", -4000), entry("a", "01", 10000), entry("b", "02", 5000, { metadata: { description: "Lunch refund" } })];

  it("lists the newest movement first with the wallet balance after each one", () => {
    const statement = walletStatement(entries);
    expect(statement.lines.map((l) => [l.id, l.moneyIn, l.amount, l.balanceAfter])).toEqual([
      ["c", false, 4000, 11000],
      ["b", true, 5000, 15000],
      ["a", true, 10000, 10000],
    ]);
    expect(statement.lines[1]?.title).toBe("Lunch refund");
    expect([statement.moneyIn, statement.moneyOut, statement.count, statement.more]).toEqual([15000, 4000, 3, false]);
  });

  it("keeps the totals and balances of the whole statement when only older lines are asked for", () => {
    const statement = walletStatement(entries, 2, 1);
    expect(statement.lines.map((l) => [l.id, l.balanceAfter])).toEqual([["a", 10000]]);
    expect([statement.moneyIn, statement.moneyOut, statement.more]).toEqual([15000, 4000, false]);
    expect(walletStatement(entries, 0, 2).more).toBe(true);
  });

  it("leaves out airtime and data sent straight to the phone, and never counts a movement twice", () => {
    const airtime = entry("d", "04", 2000, { metadata: { allowance_type: "airtime_allowance" } });
    const statement = walletStatement([...entries, airtime, entry("a", "01", 10000)]);
    expect(statement.count).toBe(3);
    expect(statement.lines[0]?.balanceAfter).toBe(11000);
  });
});

describe("savedDetails", () => {
  it("shows saved details in plain words and hides anything that looks like a secret", () => {
    expect(savedDetails({ payment_provider: "gosente", api_key: "x", approval_token: "y", cash: true, empty: "", nested: { phone_number: "0772" } })).toEqual([
      { label: "Payment provider", value: "gosente" },
      { label: "Cash", value: "Yes" },
      { label: "Nested: phone number", value: "0772" },
    ]);
    expect(savedDetails('{"note":"saved as text"}')).toEqual([{ label: "Note", value: "saved as text" }]);
  });
});
