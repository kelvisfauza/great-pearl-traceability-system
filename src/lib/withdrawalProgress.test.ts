import { describe, expect, it } from "vitest";

import { needsSecondAdmin, withdrawalProgress } from "./withdrawalProgress";

const base = { status: "Pending Admin", amount: 50_000, created_at: "2026-12-26T09:00:00Z" };
const states = (row: Parameters<typeof withdrawalProgress>[0]) => withdrawalProgress(row).steps.map((step) => `${step.label}:${step.state}`);

describe("where a withdrawal stands", () => {
  it("waits for one Admin, then Finance, at or below UGX 150,000", () => {
    expect(needsSecondAdmin({ ...base, amount: 150_000 })).toBe(false);
    const progress = withdrawalProgress(base);
    expect(progress.headline).toBe("Waiting for Admin approval");
    expect(states(base)).toEqual(["Request received:done", "Admin approval:now", "Finance release:later", "Money sent to your phone:later"]);
  });

  it("adds a second Admin above UGX 150,000", () => {
    const row = { ...base, amount: 150_001, status: "Pending Admin 2", admin_approved_at: "2026-12-26T09:05:00Z", admin_approved_by: "Musema Wyclif" };
    const progress = withdrawalProgress(row);
    expect(progress.headline).toBe("Waiting for a second Admin");
    expect(progress.steps.map((step) => step.state)).toEqual(["done", "done", "now", "later", "later"]);
    expect(progress.steps[1]?.note).toBe("By Musema Wyclif");
  });

  it("shows Finance as the stage once Admin has approved", () => {
    const progress = withdrawalProgress({ ...base, status: "Pending Finance", admin_approved_at: "2026-12-26T09:05:00Z" });
    expect(progress.state).toBe("waiting");
    expect(progress.steps.map((step) => step.state)).toEqual(["done", "done", "now", "later"]);
  });

  it("is finished only when the money was sent", () => {
    const approved = { ...base, status: "Approved", admin_approved_at: "2026-12-26T09:05:00Z", finance_approved_at: "2026-12-26T09:06:00Z" };
    expect(withdrawalProgress(approved).state).toBe("waiting");
    expect(withdrawalProgress(approved).steps.at(-1)?.state).toBe("now");
    const sent = withdrawalProgress({ ...approved, payout_status: "sent", payout_completed_at: "2026-12-26T09:07:00Z" });
    expect(sent.state).toBe("paid");
    expect(sent.steps.every((step) => step.state === "done")).toBe(true);
  });

  it("labels automatic approval and cash payment", () => {
    const row = { ...base, status: "Approved", admin_approved_at: "2026-12-26T09:05:00Z", admin_approved_by: "AUTO System approval", finance_approved_at: "2026-12-26T09:05:00Z", finance_approved_by: "AUTO System approval" };
    expect(withdrawalProgress({ ...row, payout_status: "sent" }).steps[1]?.note).toBe("Approved automatically");
    expect(withdrawalProgress({ ...row, payout_status: "cash_disbursed" }).headline).toBe("Paid in cash");
  });

  it("never calls an unconfirmed or failed payment paid or rejected", () => {
    const row = { ...base, status: "Approved", admin_approved_at: "2026-12-26T09:05:00Z", finance_approved_at: "2026-12-26T09:06:00Z" };
    expect(withdrawalProgress({ ...row, payout_status: "uncertain" }).state).toBe("checking");
    const failed = withdrawalProgress({ ...row, payout_status: "failed" });
    expect(failed.state).toBe("waiting");
    expect(failed.headline).toBe("The payment did not go through");
  });

  it("marks the stage where a request was rejected or expired, with the reason", () => {
    const rejected = withdrawalProgress({ ...base, status: "Rejected", admin_approved_at: "2026-12-26T09:05:00Z", rejection_reason: "Wrong number" });
    expect(rejected.state).toBe("stopped");
    expect(rejected.detail).toBe("Reason: Wrong number");
    expect(rejected.steps.map((step) => step.state)).toEqual(["done", "done", "stopped", "later"]);
    const expired = withdrawalProgress({ ...base, status: "Expired" });
    expect(expired.headline).toBe("Expired before it was approved");
    expect(expired.steps[1]?.state).toBe("stopped");
  });

  it("does not show an approver's email address", () => {
    const progress = withdrawalProgress({ ...base, status: "Pending Finance", admin_approved_at: "2026-12-26T09:05:00Z", admin_approved_by: "someone@greatpearlcoffee.com" });
    expect(progress.steps[1]?.note).toBeNull();
  });
});
