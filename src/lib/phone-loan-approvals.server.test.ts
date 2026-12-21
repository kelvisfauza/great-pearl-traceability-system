import { describe, expect, it } from "vitest";

import { decideLoan, listLoanApprovals } from "./phone-loan-approvals.server";

const ID = "a1000000-0000-4000-8000-000000000001";
const admin = { isAdmin: true, canApproveFinance: false, email: "ada@example.com", name: "Ada Admin" };

const loan = (over: Record<string, unknown> = {}) => ({
  id: ID,
  status: "pending_admin",
  loan_type: "long_term",
  employee_name: "Ben Borrower",
  employee_email: "ben@example.com",
  employee_phone: "0772000000",
  loan_amount: 110_000,
  original_loan_amount: null,
  total_repayable: 132_000,
  duration_months: 2,
  interest_rate: 10,
  daily_interest_rate: null,
  repayment_frequency: "monthly",
  total_weeks: null,
  weekly_installment: null,
  is_topup: false,
  topup_installment_deduction: 0,
  risk_cover_fee: 5_000,
  guarantor_name: "Sam Staff",
  guarantor_email: "sam@example.com",
  guarantor_approved: true,
  guarantor_declined: false,
  guarantor2_email: null,
  terms_accepted: true,
  terms_signature: "Ben Borrower",
  admin_approved: false,
  revision_amount: null,
  created_at: "2026-12-20T08:00:00+00:00",
  updated_at: "2026-12-20T09:00:00.123456+00:00",
  ...over,
});

// A stand-in for the database and services that records what was asked of it, in order.
function fake(row: Record<string, unknown> | null, options: { rpc?: { data?: unknown; error?: { code?: string; message: string } }; stillThere?: boolean } = {}) {
  const calls: string[] = [];
  const rpcArgs: Record<string, unknown>[] = [];
  const invoked: { name: string; body: Record<string, unknown> }[] = [];
  const query = (table: string) => {
    let updating = false;
    const builder: Record<string, unknown> = {
      select: () => builder,
      eq: () => builder,
      in: () => builder,
      order: () => builder,
      limit: () => Promise.resolve({ data: row ? [row] : [], error: null }),
      update: (values: Record<string, unknown>) => {
        updating = true;
        calls.push(`update ${table} ${String(values["status"])}`);
        return builder;
      },
      maybeSingle: () => Promise.resolve({ data: table === "loans" ? row : { salary: 200_000 }, error: null }),
      then: (resolve: (value: unknown) => unknown) => resolve({ data: updating && options.stillThere !== false ? [{ id: ID }] : [], error: null }),
    };
    return builder;
  };
  const client = {
    from: query,
    rpc: (name: string, args: Record<string, unknown>) => {
      calls.push(`rpc ${name}`);
      rpcArgs.push(args);
      return Promise.resolve({ data: options.rpc?.data ?? (options.rpc?.error ? null : { ok: true, disbursed: 95_000, settled: 0 }), error: options.rpc?.error ?? null });
    },
    functions: {
      invoke: (name: string, { body }: { body: Record<string, unknown> }) => {
        calls.push(`invoke ${name}`);
        invoked.push({ name, body });
        return Promise.resolve({ data: { ok: true }, error: null });
      },
    },
  };
  return { client: client as never, calls, rpcArgs, invoked };
}
const approve = { decision: "approve" as const, reason: "", shownAmount: 95_000 };

describe("loan requests in the phone's approvals", () => {
  it("lists a loan with the amount going to the wallet and the guarantor's answer", async () => {
    const [item] = await listLoanApprovals(fake(loan()).client, admin);
    expect(item).toMatchObject({ ref: `loan:${ID}`, title: "Long-Term Loan", amount: 110_000, canApprove: true, canReject: true, loan: { receives: 95_000, borrower: "Ben Borrower" } });
    expect(item?.facts).toContainEqual({ label: "Goes to wallet", value: "UGX 95,000" });
    expect(item?.facts).toContainEqual({ label: "Guarantor", value: "Sam Staff: approved" });
  });
  it("lists nothing for staff who are not administrators", async () => {
    expect(await listLoanApprovals(fake(loan()).client, { ...admin, isAdmin: false })).toEqual([]);
  });

  it("approves through the one database step with the amount shown and installments that cover the loan, then tells the borrower and guarantor", async () => {
    const db = fake(loan());
    const result = await decideLoan(db.client, admin, ID, approve);
    expect(result).toEqual({ ok: true, message: "Loan approved. UGX 95,000 is in Ben Borrower's wallet." });
    expect(db.calls).toEqual(["rpc approve_loan_and_disburse", "invoke send-sms", "invoke send-transactional-email", "invoke send-transactional-email"]);
    expect(db.rpcArgs[0]).toMatchObject({ p_loan_id: ID, p_disbursed: 95_000, p_expected_updated_at: "2026-12-20T09:00:00.123456+00:00" });
    const installments = db.rpcArgs[0]?.["p_installments"] as { amount_due: number }[];
    expect(installments.map((i) => i.amount_due)).toEqual([66_000, 66_000]);
    expect(db.invoked.map((call) => call.body["recipientEmail"]).filter(Boolean)).toEqual(["ben@example.com", "sam@example.com"]);
  });
  it("never approves from a phone that did not show the amount, or showed a different one", async () => {
    for (const shownAmount of [undefined, 100_000]) {
      const db = fake(loan());
      expect((await decideLoan(db.client, admin, ID, { decision: "approve", reason: "", shownAmount })).ok).toBe(false);
      expect(db.calls).toEqual([]);
    }
  });
  it("does not approve the administrator's own loan, a loan they guarantee, or one whose guarantor has not approved", async () => {
    for (const over of [{ employee_email: "ada@example.com" }, { guarantor_email: "ada@example.com" }, { guarantor_approved: false }, { status: "pending_guarantor" }]) {
      const db = fake(loan(over));
      expect((await decideLoan(db.client, admin, ID, approve)).ok).toBe(false);
      expect(db.calls).toEqual([]);
    }
  });
  it("says nothing was saved when the database refuses, and tells nobody", async () => {
    const db = fake(loan(), { rpc: { error: { code: "P0001", message: "TREASURY_INSUFFICIENT: the lending account is empty." } } });
    const result = await decideLoan(db.client, admin, ID, approve);
    expect(result).toEqual({ ok: false, message: "The loan was not approved: TREASURY_INSUFFICIENT: the lending account is empty. Nothing was saved and no money moved." });
    expect(db.calls).toEqual(["rpc approve_loan_and_disburse"]);
  });
  it("reports an answer that never came back as unknown, not as a failure", async () => {
    const db = fake(loan(), { rpc: { error: { message: "TypeError: fetch failed" } } });
    expect((await decideLoan(db.client, admin, ID, approve)).message).toContain("could not confirm");
    expect(db.calls).toEqual(["rpc approve_loan_and_disburse"]);
  });
  it("passes on the routine's own refusal", async () => {
    const db = fake(loan(), { rpc: { data: { ok: false, error: "This loan is not awaiting administrator approval." } } });
    expect(await decideLoan(db.client, admin, ID, approve)).toEqual({ ok: false, message: "This loan is not awaiting administrator approval." });
  });
  it("refuses a pure salary loan when no installments can be worked out", async () => {
    const db = fake(loan({ loan_type: "pure_salary", total_repayable: 0 }));
    expect((await decideLoan(db.client, admin, ID, { ...approve, shownAmount: 95_000 })).ok).toBe(false);
    expect(db.calls).toEqual([]);
  });

  it("rejects with the reason and tells the borrower, without paying anything", async () => {
    const db = fake(loan());
    expect(await decideLoan(db.client, admin, ID, { decision: "reject", reason: "Too soon after the last loan" })).toEqual({ ok: true, message: "Loan rejected. The borrower was told." });
    expect(db.calls).toEqual(["update loans rejected", "invoke send-sms", "invoke send-transactional-email"]);
    expect(db.invoked[0]?.body["message"]).toBe("Dear Ben Borrower, your loan request of UGX 110,000 has been declined. Reason: Too soon after the last loan.");
  });
  it("does not reject a loan another administrator already decided", async () => {
    const db = fake(loan(), { stillThere: false });
    expect((await decideLoan(db.client, admin, ID, { decision: "reject", reason: "No" })).ok).toBe(false);
    expect(db.calls).toEqual(["update loans rejected"]);
  });
  it("only administrators decide", async () => {
    expect((await decideLoan(fake(loan()).client, { ...admin, isAdmin: false }, ID, approve)).ok).toBe(false);
  });
});
