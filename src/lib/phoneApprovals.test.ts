import { describe, expect, it } from "vitest";

import { adminDecisionSms, approvalStage, awaitsPayment, leaveDecisionEmail, outcomeLine, payOutcomeLine, payPhone, payProblem, phoneActions, partMethods, partPayProblem, readPartPayAnswer, readReleaseAnswer } from "./phoneApprovals";

const admin = { isAdmin: true, canApproveFinance: false, email: "admin@example.com", name: "Ada Admin" };
const finance = { isAdmin: false, canApproveFinance: true, email: "fin@example.com", name: "Fin Officer" };
const staff = { isAdmin: false, canApproveFinance: false, email: "staff@example.com", name: "Sam Staff" };
const row = (over: Record<string, string | null>) => ({
  status: "Pending",
  type: "Expense Request",
  requestedby: "someone@example.com",
  ...over,
});

describe("phone approvals", () => {
  it("places each status at the stage the shared checks accept", () => {
    expect(approvalStage("Pending")).toBe("admin");
    expect(approvalStage("Pending Admin 2")).toBe("admin");
    expect(approvalStage("Pending Finance")).toBe("finance");
    expect(approvalStage("Admin Approved")).toBe("finance");
    expect(approvalStage("Approved")).toBeNull();
    expect(approvalStage("Rejected")).toBeNull();
  });

  it("shows a request only to the people who approve its stage", () => {
    expect(phoneActions(row({}), staff)).toBeNull();
    expect(phoneActions(row({}), finance)).toBeNull();
    expect(phoneActions(row({ status: "Pending Finance" }), admin)).toBeNull();
    expect(phoneActions(row({}), admin)).toMatchObject({ canApprove: true, canReject: true, note: null });
  });

  it("never offers a decision on the approver's own request", () => {
    expect(phoneActions(row({ requestedby: "ADMIN@example.com" }), admin)).toMatchObject({
      canApprove: false,
      canReject: false,
    });
    expect(
      phoneActions(row({ status: "Pending Finance", requestedby_name: "fin officer" }), finance),
    ).toMatchObject({ canApprove: false, canReject: false });
  });

  it("keeps the second Admin approval for a different administrator", () => {
    const second = row({ status: "Pending Admin 2", admin_approved_1_by: "Ada Admin" });
    expect(phoneActions(second, admin)).toMatchObject({ canApprove: false, canReject: true });
    expect(phoneActions(second, { ...admin, name: "Other Admin", email: "other@example.com" })).toMatchObject({
      canApprove: true,
    });
  });

  it("lets Finance approve and pay, or reject, a request waiting for Finance", () => {
    expect(phoneActions(row({ status: "Pending Finance" }), finance)).toMatchObject({ canApprove: true, canReject: true, note: null });
  });

  it("leaves requests that finish their work on the website out of phone decisions", () => {
    expect(phoneActions(row({ type: "Edit Request" }), admin)).toMatchObject({ canApprove: false, canReject: false });
    expect(phoneActions(row({ type: "Monthly Allowance Prepayment" }), admin)).toMatchObject({ canApprove: false });
  });

  it("gives leave to administrators only, and only while it is pending", () => {
    expect(phoneActions(row({ type: "Leave", status: "pending" }), admin)).toMatchObject({ canApprove: true, canReject: true });
    expect(phoneActions(row({ type: "leave", status: "pending" }), finance)).toBeNull();
    expect(phoneActions(row({ type: "Leave", status: "approved" }), admin)).toBeNull();
  });

  it("needs a way to pay, the paper reference and a saved number before anything is approved", () => {
    const ask = (over: Partial<Parameters<typeof payProblem>[0]>) =>
      payProblem({ provider: "gosente", type: "Expense Request", phone: "0772123456", documentRef: undefined, approving: true, ...over });
    expect(ask({})).toBeNull();
    expect(ask({ provider: undefined })).toBe("Choose how to pay this request.");
    expect(ask({ type: "Cash Requisition" })).toBe("Enter the reference printed on the Cash Requisition paper before paying.");
    expect(ask({ type: "Cash Requisition", documentRef: "REF-001" })).toBeNull();
    // A request approved earlier already had its paper checked.
    expect(ask({ type: "Cash Requisition", approving: false })).toBeNull();
    expect(ask({ phone: "12345" })).toMatch(/valid mobile money number/);
    expect(ask({ phone: null, provider: "cash" })).toBeNull();
  });

  it("reads a saved number in the form mobile money takes", () => {
    expect(payPhone("0772 123456")).toBe("256772123456");
    expect(payPhone("+256772123456")).toBe("256772123456");
    expect(payPhone("772123456")).toBe("256772123456");
    expect(payPhone("07721234")).toBeNull();
    expect(payPhone(null)).toBeNull();
  });

  it("lists an approved request for payment only while no money has left", () => {
    const approved = { status: "Approved", type: "Withdrawal Request" };
    expect(awaitsPayment({ ...approved, payout_status: null })).toBe(true);
    expect(awaitsPayment({ ...approved, payout_status: "failed" })).toBe(true);
    expect(awaitsPayment({ ...approved, payout_status: "sent" })).toBe(false);
    expect(awaitsPayment({ ...approved, payout_status: "processing" })).toBe(false);
    expect(awaitsPayment({ ...approved, payout_status: "uncertain" })).toBe(false);
    expect(awaitsPayment({ status: "Approved", type: "Salary Advance", payout_status: null })).toBe(false);
    expect(awaitsPayment({ status: "Pending Finance", type: "Withdrawal Request", payout_status: null })).toBe(false);
  });

  it("says plainly what happened to the payment and never tells anyone to pay again when unsure", () => {
    expect(payOutcomeLine({ ok: true, payout_status: "sent", payout_ref: "AR-1" }, "gosente", true)).toBe("Approved. Payment sent by GosentePay. Reference AR-1.");
    expect(payOutcomeLine({ ok: true, payout_status: "cash_disbursed", payout_ref: "CASH-AR-1" }, "cash", false)).toBe("Recorded as paid in cash. Reference CASH-AR-1.");
    expect(payOutcomeLine({ ok: false, payout_status: "uncertain", payout_ref: "AR-2" }, "yo", true)).toMatch(/Do not pay it again/);
    expect(payOutcomeLine(null, "gosente", true)).toMatch(/Do not pay it again/);
    expect(payOutcomeLine({ ok: false, payout_status: "failed", error: 'GosentePay: {"status":"error"}' }, "gosente", true)).toBe(
      "Approved. The payment was not sent: GosentePay did not accept it. No money left; it is waiting under Awaiting payment.",
    );
    expect(payOutcomeLine({ ok: false, payout_status: "failed", error: "Operations account cannot cover this payment" }, "gosente", false)).toBe(
      "The payment was not sent: Operations account cannot cover this payment. No money left; it is waiting under Awaiting payment.",
    );
  });

  it("writes the leave email the website sends", () => {
    expect(leaveDecisionEmail({ approved: true, leaveType: "Annual Leave", days: 1, from: "22 Dec 2026", to: "22 Dec 2026", note: null }).message).toContain("approved for 1 day:");
    expect(leaveDecisionEmail({ approved: false, leaveType: null, days: 3, from: "a", to: "b", note: "Busy season" }).message).toContain("Reason: Busy season");
  });

  it("tells the requester where the request stands after an Admin decision", () => {
    const base = { requesterName: "Sam", type: "Expense", amount: 120000, adminName: "Ada", decision: "approve" as const };
    expect(adminDecisionSms({ ...base, newStatus: "Pending Finance" })).toContain("awaiting Finance to release the funds");
    expect(adminDecisionSms({ ...base, newStatus: "Pending Admin 2" })).toContain("awaits a second admin");
    expect(adminDecisionSms({ ...base, newStatus: "Pending Finance" })).toContain("UGX 120,000");
    expect(adminDecisionSms({ ...base, decision: "reject", newStatus: "Rejected", reason: "No receipt" })).toContain(
      "REJECTED by Ada. Reason: No receipt.",
    );
    expect(outcomeLine("approve", "Pending Admin 2")).toBe("Approved. Waiting for a second administrator");
    expect(outcomeLine("approve", "Pending Finance")).toBe("Approved. Sent to Finance");
  });
});

describe("paying in parts", () => {
  it("offers sending only where the service can send, and keeps a paper meal form's choice", () => {
    expect(partMethods("provider")).toEqual(["yo", "gosentepay", "cash", "bank"]);
    expect(partMethods("expense")).toEqual(["cash", "bank"]);
    expect(partMethods("wallet_op")).toEqual(["yo", "gosentepay", "cash"]);
    expect(partMethods("provider", "cash")).toEqual(["cash"]);
    expect(partMethods("provider", "mobile_money")).toEqual(["yo", "gosentepay"]);
  });
  it("refuses more than the balance and a send with no number", () => {
    const base = { balance: 90_000, allowed: ["yo", "cash"], hasPhone: true };
    expect(partPayProblem({ ...base, amount: 90_000, method: "yo" })).toBeNull();
    expect(partPayProblem({ ...base, amount: 90_001, method: "yo" })).toContain("more than the balance");
    expect(partPayProblem({ ...base, amount: 0, method: "cash" })).toContain("whole shillings");
    expect(partPayProblem({ ...base, amount: 1000, method: "bank" })).toContain("Choose how");
    expect(partPayProblem({ ...base, hasPhone: false, amount: 1000, method: "yo" })).toContain("Enter the mobile money number");
    expect(partPayProblem({ ...base, hasPhone: false, amount: 1000, method: "yo", typedPhone: "0772123456" })).toBeNull();
    expect(partPayProblem({ ...base, amount: 1000, method: "yo", typedPhone: "12345" })).toContain("valid mobile money number");
  });
  it("never reads a missing answer as a failure", () => {
    expect(readPartPayAnswer(null).state).toBe("unknown");
    expect(readPartPayAnswer({ ok: false, error: "Amount is more than the balance left (UGX 90,000)" })).toMatchObject({ state: "refused" });
    expect(readPartPayAnswer({ ok: true, fullyPaid: false, paid: 60_000, total: 120_000, balance: 60_000 }).message).toContain("Balance left UGX 60,000");
    expect(readPartPayAnswer({ ok: true, fullyPaid: true, total: 120_000 }).message).toContain("Fully paid");
    expect(readReleaseAnswer(undefined, false).state).toBe("unknown");
    expect(readReleaseAnswer({ ok: false, error: "GosentePay: insufficient float {x}" }, false).message).not.toContain("GosentePay");
  });
});
