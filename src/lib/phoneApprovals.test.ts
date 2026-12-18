import { describe, expect, it } from "vitest";

import { adminDecisionSms, approvalStage, outcomeLine, phoneActions } from "./phoneApprovals";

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

  it("lets Finance reject on the phone but leaves approve-and-pay to the website", () => {
    expect(phoneActions(row({ status: "Pending Finance" }), finance)).toMatchObject({
      canApprove: false,
      canReject: true,
    });
  });

  it("leaves requests that finish their work on the website, and leave, out of phone decisions", () => {
    expect(phoneActions(row({ type: "Edit Request" }), admin)).toMatchObject({ canApprove: false, canReject: false });
    expect(phoneActions(row({ type: "Monthly Allowance Prepayment" }), admin)).toMatchObject({ canApprove: false });
    expect(phoneActions(row({ type: "Leave" }), admin)).toBeNull();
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
