import { describe, expect, it } from "vitest";

import { approvalTrack, myPart } from "./approvalTracker";

const me = { email: "admin@example.com", name: "Grace Admin" };
const base = { status: "Pending Finance", amount: 50_000, created_at: "2027-01-02T09:00:00Z", admin_approved_at: "2027-01-02T09:05:00Z", admin_approved_by: "Grace Admin" };

describe("approval tracker", () => {
  it("names what the approver did, by name or email, and nothing for someone else's approval", () => {
    expect(myPart(base, me)).toBe("You approved it as Admin");
    expect(myPart({ ...base, admin_approved_by: null, admin_approved_1_by: "ADMIN@example.com" }, me)).toBe("You gave the first Admin approval");
    expect(myPart({ ...base, finance_approved_by: "Grace Admin" }, me)).toBe("You released it as Finance");
    expect(myPart({ ...base, admin_approved_by: "Someone Else" }, me)).toBeNull();
  });

  it("shows a request waiting for Finance after Admin approved", () => {
    const track = approvalTrack(base);
    expect(track.state).toBe("waiting");
    expect(track.headline).toBe("Approved. Waiting for Finance to release the money");
  });

  it("shows a large request waiting for the second administrator", () => {
    const track = approvalTrack({ ...base, status: "Pending Admin 2", amount: 300_000, admin_approved_1_by: "Grace Admin" });
    expect(track.headline).toBe("Waiting for a second Admin");
  });

  it("shows money released once the payment went out", () => {
    const track = approvalTrack({ ...base, status: "Approved", finance_approved_at: "2027-01-02T10:00:00Z", payout_status: "sent", payout_completed_at: "2027-01-02T10:01:00Z" });
    expect(track.state).toBe("paid");
    expect(track.headline).toBe("Money released");
    expect(track.steps.at(-1)).toMatchObject({ label: "Money released", state: "done" });
  });

  it("says who a Yo Payments approval was sent to", () => {
    const now = Date.parse("2027-01-02T11:00:00Z");
    const track = approvalTrack({ ...base, status: "Approved", finance_approved_at: "2027-01-02T10:00:00Z", payout_status: "sent", details: { yo_approval: { sent_at: "2027-01-02T10:30:00Z", sent_to_name: "Musema Wyclif" } } }, now);
    expect(track.state).toBe("waiting");
    expect(track.headline).toBe("Sent to Musema Wyclif for approval on Yo Payments");
  });

  it("shows a rejection with its reason and never as released", () => {
    const track = approvalTrack({ ...base, status: "Rejected", rejection_reason: "Not enough balance" });
    expect(track.state).toBe("stopped");
    expect(track.detail).toBe("Reason: Not enough balance");
  });
});
