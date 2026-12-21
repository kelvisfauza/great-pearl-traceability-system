import { describe, expect, it } from "vitest";

import { decidePendingApproval } from "./phone-approvals.server";

const ID = "a1000000-0000-4000-8000-000000000001";
const finance = { isAdmin: false, canApproveFinance: true, email: "fin@example.com", name: "Fin Officer" };
const admin = { isAdmin: true, canApproveFinance: false, email: "admin@example.com", name: "Ada Admin" };

// A stand-in for the database and services that records what was asked of it, in order.
function fake(row: Record<string, unknown> | null, options: { payout?: unknown; refs?: string[]; leaveStillPending?: boolean } = {}) {
  const calls: string[] = [];
  const invoked: { name: string; body: Record<string, unknown> }[] = [];
  const query = (table: string) => {
    const state = { update: false, filters: [] as string[] };
    const builder: Record<string, unknown> = {
      select: () => builder,
      eq: (column: string, value: unknown) => {
        state.filters.push(`${column}=${String(value)}`);
        return builder;
      },
      ilike: () => builder,
      or: () => builder,
      update: () => {
        state.update = true;
        calls.push(`update ${table}`);
        return builder;
      },
      insert: () => {
        calls.push(`insert ${table}`);
        return Promise.resolve({ error: null });
      },
      maybeSingle: () => {
        if (table === "approval_requests") return Promise.resolve({ data: row, error: null });
        if (table === "expense_template_refs") {
          const ref = state.filters.find((f) => f.startsWith("ref="))?.slice(4) ?? "";
          return Promise.resolve({ data: (options.refs ?? []).includes(ref) ? { ref } : null, error: null });
        }
        return Promise.resolve({ data: { name: "Alex Practice", phone: "0772000000" }, error: null });
      },
      then: (resolve: (value: unknown) => unknown) =>
        resolve({ data: state.update && table === "approval_requests" && options.leaveStillPending !== false ? [{ id: ID }] : [], error: null }),
    };
    return builder;
  };
  const client = {
    from: query,
    rpc: (name: string) => {
      calls.push(`rpc ${name}`);
      return Promise.resolve({ data: { ok: true, status: "Approved" }, error: null });
    },
    functions: {
      invoke: (name: string, { body }: { body: Record<string, unknown> }) => {
        calls.push(`invoke ${name}`);
        invoked.push({ name, body });
        if (name === "disburse-approval-request") return Promise.resolve({ data: options.payout ?? { ok: true, payout_status: "sent", payout_ref: "AR-1" }, error: null });
        return Promise.resolve({ data: { ok: true }, error: null });
      },
    },
  };
  return { client: client as never, calls, invoked };
}

const request = (over: Record<string, unknown> = {}) => ({
  id: ID,
  type: "Withdrawal Request",
  title: "Wallet withdrawal",
  amount: 50_000,
  status: "Pending Finance",
  requestedby: "alex@example.com",
  requestedby_name: "Alex Practice",
  disbursement_phone: "0772123456",
  details: {},
  payout_status: null,
  ...over,
});
const approve = (over: Record<string, unknown> = {}) => ({ ref: `request:${ID}`, decision: "approve" as const, ...over });

describe("Finance approve-and-pay from the phone", () => {
  it("approves through the shared check, then asks the payment service once", async () => {
    const db = fake(request());
    const result = await decidePendingApproval(db.client, finance, approve({ provider: "gosente" }));
    expect(result).toEqual({ ok: true, message: "Approved. Payment sent by GosentePay. Reference AR-1." });
    expect(db.calls.indexOf("rpc decide_finance_approval")).toBeLessThan(db.calls.indexOf("invoke disburse-approval-request"));
    expect(db.calls.filter((c) => c === "invoke disburse-approval-request")).toHaveLength(1);
    expect(db.invoked.find((c) => c.name === "disburse-approval-request")?.body).toMatchObject({ request_id: ID, provider: "gosente", actor_email: "fin@example.com" });
  });

  it("approves nothing when the payment could not be made", async () => {
    const noWay = fake(request());
    expect((await decidePendingApproval(noWay.client, finance, approve())).ok).toBe(false);
    const noNumber = fake(request({ disbursement_phone: null }));
    expect((await decidePendingApproval(noNumber.client, finance, approve({ provider: "yo" }))).message).toMatch(/no valid mobile money number/);
    const badRef = fake(request({ type: "Cash Requisition" }), { refs: ["REF-1"] });
    expect((await decidePendingApproval(badRef.client, finance, approve({ provider: "cash", documentRef: "REF-9" }))).message).toMatch(/never issued/);
    for (const db of [noWay, noNumber, badRef]) expect(db.calls.filter((c) => c.startsWith("rpc") || c.startsWith("invoke"))).toEqual([]);
  });

  it("marks the paper reference used once the request is approved", async () => {
    const db = fake(request({ type: "Cash Requisition" }), { refs: ["REF-1"], payout: { ok: true, payout_status: "cash_disbursed", payout_ref: "CASH-AR-1" } });
    const result = await decidePendingApproval(db.client, finance, approve({ provider: "cash", documentRef: "REF-1" }));
    expect(result.message).toBe("Approved. Recorded as paid in cash. Reference CASH-AR-1.");
    expect(db.calls).toContain("update expense_template_refs");
  });

  it("never reports an unknown outcome as a failure", async () => {
    const db = fake(request(), { payout: { ok: false, payout_status: "uncertain", payout_ref: "AR-2", error: "timeout" } });
    expect((await decidePendingApproval(db.client, finance, approve({ provider: "gosente" }))).message).toMatch(/Do not pay it again/);
  });

  it("pays an approved request without approving it again, and only for Finance", async () => {
    const db = fake(request({ status: "Approved", payout_status: "failed" }));
    const result = await decidePendingApproval(db.client, finance, { ref: `payout:${ID}`, decision: "approve", provider: "gosente" });
    expect(result.message).toBe("Payment sent by GosentePay. Reference AR-1.");
    expect(db.calls.some((c) => c.startsWith("rpc"))).toBe(false);
    const sent = fake(request({ status: "Approved", payout_status: "sent" }));
    expect((await decidePendingApproval(sent.client, finance, { ref: `payout:${ID}`, decision: "approve", provider: "gosente" })).ok).toBe(false);
    const other = fake(request({ status: "Approved", payout_status: "failed" }));
    expect((await decidePendingApproval(other.client, admin, { ref: `payout:${ID}`, decision: "approve", provider: "gosente" })).ok).toBe(false);
    expect(sent.calls.concat(other.calls).some((c) => c.startsWith("invoke"))).toBe(false);
  });
});

describe("leave decided from the phone", () => {
  const leave = request({ type: "Leave", status: "pending", details: { leave_type: "Annual Leave", start_date: "2026-12-22", end_date: "2026-12-24", days: 3 } });
  it("approves pending leave and emails the employee, with no payment", async () => {
    const db = fake(leave);
    expect(await decidePendingApproval(db.client, admin, approve())).toEqual({ ok: true, message: "Leave approved. The employee was emailed." });
    expect(db.calls).toContain("invoke send-transactional-email");
    expect(db.calls.some((c) => c.includes("disburse") || c.startsWith("rpc"))).toBe(false);
  });
  it("needs a reason to reject, and refuses leave someone already decided", async () => {
    expect((await decidePendingApproval(fake(leave).client, admin, { ref: `request:${ID}`, decision: "reject" })).ok).toBe(false);
    const late = fake(leave, { leaveStillPending: false });
    expect((await decidePendingApproval(late.client, admin, approve())).message).toMatch(/already decided/);
    expect(late.calls.some((c) => c.startsWith("invoke"))).toBe(false);
  });
  it("is not for Finance staff who are not administrators", async () => {
    expect((await decidePendingApproval(fake(leave).client, finance, approve())).ok).toBe(false);
  });
});
