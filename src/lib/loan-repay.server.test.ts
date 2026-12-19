import { describe, expect, it } from "vitest";

import { LoanRepaymentInput } from "./api-schemas/loan-request";
import { loanRepaymentDesk, repayLoan } from "./loan-repay.server";

const USER = "11111111-1111-4111-8111-111111111111";
const LOAN = "aaaaaaaa-0000-4000-8000-000000000001";
const REF = "LOANREPAY-WALLET-aaaaaaaa-1797672000000-AB12";

// A stand-in for the database routines and the email service: calls are recorded and answered from the
// test, so no real payment or message is made. The routines themselves are checked against a practice database.
function fake(answer: Record<string, unknown>) {
  const rpcs: { name: string; args: unknown }[] = [];
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) chain[method] = () => chain;
  chain["maybeSingle"] = () => Promise.resolve({ data: { name: "Practice Person", email: "practice@example.com" }, error: null });
  const client = {
    from: () => chain,
    rpc: (name: string, args: unknown) => (rpcs.push({ name, args }), Promise.resolve({ data: answer, error: null })),
    functions: { invoke: (name: string, request: { body: Record<string, unknown> }) => (calls.push({ name, body: request.body }), Promise.resolve({ data: { ok: true }, error: null })) },
  };
  return { client: client as never, rpcs, calls };
}

const entry = { loanId: LOAN, amount: 60_000, reference: REF, seenPayoff: 159_600 };

describe("repaying a loan from the phone", () => {
  it("shows the payoff and free wallet money the database worked out", async () => {
    const { client, rpcs } = fake({ ok: true, payoff: 159_600, remaining: 170_100, wallet_available: 300_000 });
    expect(await loanRepaymentDesk(client, LOAN)).toEqual({ ok: true, message: "", payoff: 159_600, remaining: 170_100, walletAvailable: 300_000, minimum: 500 });
    expect(rpcs).toEqual([{ name: "loan_wallet_repayment_quote", args: { p_loan_id: LOAN } }]);
  });

  it("passes the payment to the database routine with the figure the borrower saw, then confirms by email", async () => {
    const { client, rpcs, calls } = fake({ ok: true, already: false, amount: 60_000, new_remaining_balance: 110_100, is_fully_paid: false });
    expect(await repayLoan(client, USER, entry)).toEqual({ ok: true, message: "UGX 60,000 paid from your wallet. UGX 110,100 is still owed on the schedule.", closed: false, payoff: null });
    expect(rpcs).toEqual([{ name: "repay_loan_from_wallet", args: { p_loan_id: LOAN, p_amount: 60_000, p_reference: REF, p_seen_payoff: 159_600 } }]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toMatchObject({ templateName: "loan-repayment", recipientEmail: "practice@example.com", idempotencyKey: `loan-repay-${REF}` });
  });

  it("says when the loan is fully repaid", async () => {
    const { client } = fake({ ok: true, already: false, amount: 99_100, new_remaining_balance: 0, is_fully_paid: true });
    expect(await repayLoan(client, USER, { ...entry, amount: 99_100, seenPayoff: 99_100 })).toMatchObject({ ok: true, closed: true, message: "UGX 99,100 paid from your wallet. This loan is now fully repaid." });
  });

  it("reports a refusal in the database's words, hands back a changed payoff, and sends no email", async () => {
    const changed = fake({ ok: false, code: "payoff_changed", payoff: 160_300, message: "The amount owed on this loan has changed. Please check the new figure and try again." });
    expect(await repayLoan(changed.client, USER, entry)).toEqual({ ok: false, message: "The amount owed on this loan has changed. Please check the new figure and try again.", closed: false, payoff: 160_300 });
    const short = fake({ ok: false, code: "insufficient", payoff: 159_600, message: "Your wallet has UGX 40,000 available for this payment." });
    expect(await repayLoan(short.client, USER, entry)).toMatchObject({ ok: false, payoff: null, message: "Your wallet has UGX 40,000 available for this payment." });
    expect(changed.calls.length + short.calls.length).toBe(0);
  });

  it("answers a repeated payment without a second email", async () => {
    const { client, calls } = fake({ ok: true, already: true, amount: 60_000, new_remaining_balance: 110_100, is_fully_paid: false });
    expect((await repayLoan(client, USER, entry)).ok).toBe(true);
    expect(calls).toHaveLength(0);
  });

  it("accepts only a reference made for this kind of payment", () => {
    expect(LoanRepaymentInput.safeParse(entry).success).toBe(true);
    expect(LoanRepaymentInput.safeParse({ ...entry, reference: "SEND-1797672000000-AB12" }).success).toBe(false);
    expect(LoanRepaymentInput.safeParse({ ...entry, amount: 60_000.5 }).success).toBe(false);
  });
});
