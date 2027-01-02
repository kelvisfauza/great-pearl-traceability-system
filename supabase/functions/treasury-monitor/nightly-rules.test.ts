import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildEmail, decideFailedWithdrawal, nightlyDue, summaryNeedsAttention, type Summary } from "./nightly-rules.ts";

const held = { provider: "gosente", reference: "AR-1", walletReference: "WD-APPROVAL-x-AR-1", debitHeld: true, partPaid: false };

Deno.test("returns money only on a matching confirmed failure", () => {
  assertEquals(decideFailedWithdrawal(held, { outcome: "failed", matches: true }).action, "return");
});
Deno.test("never returns money when the provider is unsure, unreachable or mismatched", () => {
  assertEquals(decideFailedWithdrawal(held, null).action, "review");
  assertEquals(decideFailedWithdrawal(held, { outcome: "unknown", matches: true }).action, "review");
  assertEquals(decideFailedWithdrawal(held, { outcome: "failed", matches: false }).action, "review");
});
Deno.test("a payout the provider says succeeded is never returned", () => {
  assertEquals(decideFailedWithdrawal(held, { outcome: "successful", matches: true }).action, "review");
});
Deno.test("already returned, part-paid, cash and reference-less withdrawals are not auto-returned", () => {
  assertEquals(decideFailedWithdrawal({ ...held, debitHeld: false }, { outcome: "failed", matches: true }).action, "none");
  assertEquals(decideFailedWithdrawal({ ...held, partPaid: true }, { outcome: "failed", matches: true }).action, "review");
  assertEquals(decideFailedWithdrawal({ ...held, provider: "cash" }, { outcome: "failed", matches: true }).action, "review");
  assertEquals(decideFailedWithdrawal({ ...held, reference: null }, { outcome: "failed", matches: true }).action, "review");
});
Deno.test("runs from midnight to 6 am Uganda time, dated by the Uganda day", () => {
  assertEquals(nightlyDue(new Date("2027-01-02T21:05:00Z")), { due: true, date: "2027-01-03" });
  assertEquals(nightlyDue(new Date("2027-01-02T20:05:00Z")), { due: false, date: "2027-01-02" });
  assertEquals(nightlyDue(new Date("2027-01-03T03:05:00Z")).due, false);
});
Deno.test("email says balanced only when nothing needs attention", () => {
  const base: Summary = { date: "2027-01-03", returned: [], review: [], unconfirmed: [], failed_last_day: 0, accounts: [], open_alerts: 0, errors: [],
    balance: { expected: 1000000, actual: 1010000, difference: 10000, threshold: 50000, yo: 400000, gosente: 110000, bank: 500000, yo_checked_at: null, yo_fresh: true } };
  assertEquals(summaryNeedsAttention(base), false);
  assert(buildEmail(base, "Fauza").subject.endsWith("all balanced"));
  const off = { ...base, balance: { ...base.balance!, difference: -60000 } };
  assert(buildEmail(off, "Fauza").subject.endsWith("needs your attention"));
  assert(buildEmail(off, "Fauza").text.includes("NOT balanced"));
  assert(summaryNeedsAttention({ ...base, review: [{ name: "A", amount: 1, reference: "r", reason: "x" }] }));
  assert(summaryNeedsAttention({ ...base, balance: null }));
  assert(!/gosente|yo payments/i.test(buildEmail(base, "Fauza").text));
});

import { decideManualReturn } from "./nightly-rules.ts";

Deno.test("an administrator can return a failure the payment company confirmed", () => {
  const d = decideManualReturn(held, { outcome: "failed", matches: true });
  assertEquals([d.state, d.canReturn], ["confirmed_failed", true]);
});
Deno.test("an administrator can never return a paid, processing, part-paid or unreachable withdrawal", () => {
  assertEquals(decideManualReturn(held, { outcome: "successful", matches: true }).canReturn, false);
  assertEquals(decideManualReturn(held, { outcome: "unknown", matches: true }).canReturn, false);
  assertEquals(decideManualReturn(held, null).canReturn, false);
  assertEquals(decideManualReturn({ ...held, partPaid: true }, { outcome: "failed", matches: true }).canReturn, false);
  assertEquals(decideManualReturn({ ...held, debitHeld: false }, { outcome: "failed", matches: true }).canReturn, false);
});
Deno.test("without the payment company's confirmation nothing is returned: no record, cash and bank", () => {
  const none = decideManualReturn(held, { outcome: "unknown", matches: false });
  assertEquals([none.state, none.canReturn], ["no_record", false]);
  assertEquals(decideManualReturn(held, { outcome: "failed", matches: false }).canReturn, false);
  assertEquals(decideManualReturn({ ...held, provider: "cash" }, null).canReturn, false);
  assertEquals(decideManualReturn({ ...held, provider: "bank" }, { outcome: "failed", matches: true }).canReturn, false);
});
