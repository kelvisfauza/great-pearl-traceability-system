import { describe, expect, it } from "vitest";

import { approvalQueues, requestStage, transactionTitle } from "./staffHome";

const counts = {
  requests: [
    { id: "1", status: "Pending", type: "Expense Request" },
    { id: "2", status: "Pending Finance", type: "Expense Request" },
    { id: "3", status: "pending_admin", type: "Leave" },
    { id: "4", status: "Approved", type: "Expense Request" },
  ],
  providers: [{ id: "p1", status: "pending" }],
  loans: 2,
  instant: 1,
  edits: 0,
  deletions: 3,
};
const count = (queues: { key: string; count: number }[], key: string) => queues.find((q) => q.key === key)?.count;

describe("phone home approvals", () => {
  it("shows no approval queues to staff who approve nothing", () => {
    expect(approvalQueues({ isAdmin: false, canApproveFinance: false }, counts, "2026-12-18")).toEqual([]);
  });

  it("shows an Admin the same queues the website counts beside Approvals", () => {
    const queues = approvalQueues({ isAdmin: true, canApproveFinance: false }, counts, "2026-12-18");
    expect(count(queues, "approvals")).toBe(2); // one pending request plus one pending provider submission
    expect(count(queues, "loans")).toBe(2);
    expect(count(queues, "instant")).toBe(1);
    expect(count(queues, "deletions")).toBe(3);
    expect(count(queues, "leave")).toBe(1);
    expect(count(queues, "finance")).toBeUndefined();
  });

  it("shows a Finance approver only the Finance stage", () => {
    const queues = approvalQueues({ isAdmin: false, canApproveFinance: true }, counts, "2026-12-18");
    expect(queues.map((q) => q.key)).toEqual(["finance"]);
    expect(count(queues, "finance")).toBe(1);
  });

  it("follows Admin first, Finance last for a person's own request", () => {
    expect(requestStage("Pending")).toBe("With Admin");
    expect(requestStage("pending_admin_2")).toBe("With Admin");
    expect(requestStage("Admin Approved")).toBe("With Finance");
    expect(requestStage("pending_finance")).toBe("With Finance");
    expect(requestStage("Approved")).toBeNull();
    expect(requestStage("Rejected")).toBeNull();
  });
});

describe("phone home transactions", () => {
  it("uses the description saved with the entry", () => {
    expect(transactionTitle({ entry_type: "DEPOSIT", metadata: { description: "Lunch allowance" } })).toBe(
      "Lunch allowance",
    );
  });

  it("names a withdrawal specifically when no description was saved", () => {
    expect(transactionTitle({ entry_type: "WITHDRAWAL", amount: -5000, metadata: { channel: "CASH" } })).toBe(
      "Cash Withdrawal",
    );
  });

  it("falls back to the entry type in plain words", () => {
    expect(transactionTitle({ entry_type: "MONTHLY_SALARY", metadata: null })).toBe("Monthly salary");
  });
});
