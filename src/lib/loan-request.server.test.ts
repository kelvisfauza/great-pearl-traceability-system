import { describe, expect, it } from "vitest";

import { evaluateLoan, loanRequestDesk, loanTerms, submitLoan } from "./loan-request.server";

const now = new Date("2026-12-19T08:00:00Z");
const USER = "11111111-1111-4111-8111-111111111111";
const ALEX = "22222222-2222-4222-8222-222222222222";
const EVALUATION = "33333333-3333-4333-8333-333333333333";

interface SavedLoan {
  id: string;
  status: string;
  is_defaulted?: boolean;
  created_at: string;
  loan_amount: number;
  loan_type: string;
  duration_months: number;
}

// A stand-in for the database and the services: every save and call is recorded and answered from the test,
// so no real loan request, evaluation or message is made.
function fake(options: { loans?: SavedLoan[]; evaluation?: Record<string, unknown> | null; salary?: number; noticeFails?: boolean; report?: Record<string, unknown> }) {
  const inserts: { table: string; value: Record<string, unknown> }[] = [];
  const calls: { name: string; body: Record<string, unknown> }[] = [];
  const evaluation =
    options.evaluation === undefined
      ? { id: EVALUATION, employee_email: "Practice@example.com", decision: "approve", max_limit: 900_000, recommended_amount: 600_000, risk_score: 55, valid_until: "2026-12-26T08:00:00Z", created_at: "2026-12-19T07:55:00Z" }
      : options.evaluation;
  const from = (table: string) => {
    let wrote = false;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "order", "limit", "eq"]) chain[method] = () => chain;
    chain["insert"] = (value: Record<string, unknown>) => ((wrote = true), inserts.push({ table, value }), chain);
    const answer = () => {
      if (wrote) return { data: { id: "loan-1" }, error: null };
      if (table === "employees") return { data: { id: "e1", name: "Practice Person", email: "practice@example.com", phone: "0772000111", position: "Clerk", department: "Store", salary: options.salary ?? 400_000 }, error: null };
      if (table === "loans") return { data: options.loans ?? [], error: null };
      if (table === "loan_evaluations") return { data: evaluation, error: null };
      return { data: null, error: null };
    };
    chain["maybeSingle"] = () => Promise.resolve(answer());
    chain["single"] = () => Promise.resolve(answer());
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(answer()).then(resolve);
    return chain;
  };
  const rpc = () =>
    Promise.resolve({
      data: [
        { id: ALEX, name: "Alex Practice", email: "alex@example.com", phone: "0772000222" },
        { id: "e1", name: "Practice Person", email: "Practice@example.com", phone: "0772000111" },
      ],
      error: null,
    });
  const invoke = (name: string, request: { body: Record<string, unknown> }) => {
    calls.push({ name, body: request.body });
    if (name === "loan-evaluation") return Promise.resolve({ data: options.report ?? { ok: true, report: { ...evaluation, factors: ["Steady salary"] } }, error: null });
    return Promise.resolve({ data: { ok: true }, error: options.noticeFails ? new Error("down") : null });
  };
  return { client: { from, rpc, functions: { invoke } } as never, inserts, calls };
}

const ask = { kind: "quick" as const, amount: 200_000, months: 2, frequency: "weekly" as const, guarantorId: ALEX, evaluationId: EVALUATION };
const signed = { ...ask, signature: "practice person", seenTotal: 252_000 };

describe("asking for a loan from the phone", () => {
  it("offers the three phone products and colleagues as guarantors, never the borrower", async () => {
    const desk = await loanRequestDesk(fake({}).client, USER);
    expect(desk.products.map((product) => product.kind)).toEqual(["quick", "long_term", "pure_salary"]);
    expect(desk.guarantors).toEqual([{ id: ALEX, name: "Alex Practice" }]);
    expect(desk).toMatchObject({ closed: null, borrowerName: "Practice Person", evaluationFee: 10_000, salaryLoanMonthly: 200_000 });
  });

  it("evaluates only the borrower's own request, without guarantor details", async () => {
    const { client, calls } = fake({});
    const answer = await evaluateLoan(client, USER, { kind: "quick", amount: 200_000, months: 2 });
    expect(answer).toMatchObject({ ok: true, evaluation: { verdict: "Approved", maxLimit: 900_000, riskCoverPercent: 5 } });
    expect(calls).toEqual([{ name: "loan-evaluation", body: { employee_email: "practice@example.com", requested_amount: 200_000, requested_loan_type: "quick", requested_duration: 2 } }]);
  });

  it("shows the priced terms before signing and saves nothing", async () => {
    const { client, inserts } = fake({});
    const { terms } = await loanTerms(client, USER, ask, now);
    expect(terms).toMatchObject({ principal: 210_000, riskCoverFee: 10_000, payout: 190_000, interest: 42_000, totalRepayable: 252_000, installments: 8, installment: 31_500, guarantor: "Alex Practice", firstDue: "26 Dec 2026" });
    expect(terms?.sections).toHaveLength(12);
    expect(JSON.stringify(terms)).not.toContain("0772000222");
    expect(inserts).toHaveLength(0);
  });

  it("saves the signed request as the website does and sends the guarantor their code", async () => {
    const { client, inserts, calls } = fake({});
    const answer = await submitLoan(client, USER, signed, now);
    expect(answer.ok).toBe(true);
    expect(answer.message).toContain("Alex Practice has been sent an approval code");
    expect(inserts).toHaveLength(1);
    expect(inserts[0]?.value).toMatchObject({
      employee_email: "practice@example.com",
      loan_amount: 210_000,
      risk_cover_rate: 0.05,
      risk_cover_fee: 10_000,
      total_repayable: 252_000,
      remaining_balance: 252_000,
      weekly_installment: 31_500,
      total_weeks: 8,
      status: "pending_guarantor",
      guarantor_email: "alex@example.com",
      guarantor_approved: false,
      loan_type: "quick",
      terms_accepted: true,
      terms_signature: "practice person",
    });
    expect(String(inserts[0]?.value["guarantor_approval_code"])).toMatch(/^\d{6}$/);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ name: "send-transactional-email", body: { recipientEmail: "alex@example.com", idempotencyKey: "loan-guarantor-loan-1" } });
  });

  it("sends a salary loan straight to Admin with no guarantor", async () => {
    const { client, inserts, calls } = fake({});
    const answer = await submitLoan(client, USER, { kind: "pure_salary", amount: 290_000, months: 2, frequency: "monthly", evaluationId: EVALUATION, signature: "Practice Person", seenTotal: 390_000 }, now);
    expect(answer.message).toContain("sent for Admin approval");
    expect(inserts[0]?.value).toMatchObject({ status: "pending_admin", guarantor_email: null, guarantor_approval_code: null, guarantor_approved: false, monthly_installment: 200_000, weekly_installment: null });
    expect(calls).toHaveLength(0);
  });

  it("saves nothing without a guarantor, the right name, the figures that were shown, or a usable evaluation", async () => {
    const tries: [Record<string, unknown>, Parameters<typeof fake>[0], string][] = [
      [{ guarantorId: undefined }, {}, "Choose a colleague"],
      [{ guarantorId: "e1e1e1e1-1111-4111-8111-111111111111" }, {}, "cannot be chosen"],
      [{ signature: "Someone Else" }, {}, "Type your full name"],
      [{ seenTotal: 250_000 }, {}, "figures for this loan have changed"],
      [{ amount: 900_002 }, {}, "evaluated maximum is UGX 900,000"],
      [{}, { evaluation: null }, "evaluation first"],
      [{}, { evaluation: { id: EVALUATION, employee_email: "other@example.com", decision: "approve", max_limit: 900_000, valid_until: "2026-12-26T08:00:00Z", created_at: "2026-12-19T07:55:00Z" } }, "evaluation first"],
      [{}, { loans: [{ id: "old", status: "rejected", created_at: "2026-12-19T07:56:00Z", loan_amount: 110_000, loan_type: "quick", duration_months: 1 }] }, "evaluation first"],
      [{}, { loans: [{ id: "late", status: "active", is_defaulted: true, created_at: "2026-10-01T08:00:00Z", loan_amount: 110_000, loan_type: "quick", duration_months: 1 }] }, "overdue loan"],
    ];
    for (const [change, options, expected] of tries) {
      const { client, inserts, calls } = fake(options);
      const answer = await submitLoan(client, USER, { ...signed, ...change } as typeof signed, now);
      expect(answer.ok, expected).toBe(false);
      expect(answer.message).toContain(expected);
      expect(inserts).toHaveLength(0);
      expect(calls).toHaveLength(0);
    }
  });

  it("answers a repeat within two minutes as already sent, and refuses another while one is waiting", async () => {
    const waiting = (created_at: string) => fake({ loans: [{ id: "loan-1", status: "pending_guarantor", created_at, loan_amount: 210_000, loan_type: "quick", duration_months: 2 }] });
    const repeat = waiting("2026-12-19T07:59:00Z");
    expect(await submitLoan(repeat.client, USER, signed, now)).toEqual({ ok: true, message: "Your loan request was already sent." });
    const later = waiting("2026-12-19T07:00:00Z");
    expect((await submitLoan(later.client, USER, signed, now)).message).toContain("already have a loan request waiting");
    expect(repeat.inserts.length + later.inserts.length).toBe(0);
  });

  it("keeps the saved request when the guarantor's notice fails, and says so", async () => {
    const { client, inserts } = fake({ noticeFails: true });
    const answer = await submitLoan(client, USER, signed, now);
    expect(answer.ok).toBe(true);
    expect(answer.message).toContain("We could not send Alex Practice the approval code");
    expect(inserts).toHaveLength(1);
  });
});
