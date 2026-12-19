import { describe, expect, it } from "vitest";

import { leaveDays, leaveIsWaiting, leaveProblem, leaveStateLabel } from "./leaveRequest";

describe("leave request rules", () => {
  it("counts both the first and the last day", () => {
    expect(leaveDays("2026-12-24", "2026-12-24")).toBe(1);
    expect(leaveDays("2026-12-24", "2026-12-28")).toBe(5);
    expect(leaveDays("2026-12-30", "2027-01-02")).toBe(4);
  });
  it("refuses an end before the start and dates that do not exist", () => {
    expect(leaveDays("2026-12-28", "2026-12-24")).toBeNull();
    expect(leaveProblem({ type: "Annual Leave", start: "2026-12-28", end: "2026-12-24" })).toContain("before the first day");
    expect(leaveProblem({ type: "Annual Leave", start: "2026-02-30", end: "2026-03-01" })).toContain("first day");
    expect(leaveProblem({ type: "Holiday", start: "2026-12-24", end: "2026-12-28" })).toContain("type of leave");
    expect(leaveProblem({ type: "Sick Leave", start: "2026-12-24", end: "2026-12-28" })).toBeNull();
  });
  it("words the saved statuses", () => {
    expect(leaveStateLabel("Pending Admin")).toBe("Waiting for Admin");
    expect(leaveStateLabel("approved")).toBe("Approved");
    expect(leaveStateLabel("expired")).toBe("Expired");
    expect(leaveIsWaiting("Pending Admin")).toBe(true);
    expect(leaveIsWaiting("approved")).toBe(false);
  });
});
