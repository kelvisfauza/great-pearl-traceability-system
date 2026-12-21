import { describe, expect, it } from "vitest";

import {
  lunchActions,
  lunchListProblem,
  lunchPhoneFee,
  lunchReleaseLine,
  LUNCH_STANDARD,
  perDiemState,
} from "./lunchAllowance";

const person = { name: "Ben", phone: "0772 123456" };

describe("lunch allowance rules", () => {
  it("uses UGX 3,000 as the standard and the GosentePay fee tiers", () => {
    expect(LUNCH_STANDARD).toBe(3000);
    expect(lunchPhoneFee(3000)).toBe(1600);
    expect(lunchPhoneFee(60_000)).toBe(1600);
    expect(lunchPhoneFee(60_001)).toBe(2200);
  });

  it("refuses a list without people, a bad amount, a bad date or a missing phone", () => {
    expect(
      lunchListProblem({ date: "2026-12-21", amount: 3000, people: [person] }),
    ).toBeNull();
    expect(
      lunchListProblem({ date: "2026-12-21", amount: 3000, people: [] }),
    ).toMatch(/at least one/);
    expect(
      lunchListProblem({ date: "2026-12-21", amount: 499, people: [person] }),
    ).toMatch(/between/);
    expect(
      lunchListProblem({
        date: "2026-12-21",
        amount: 100_001,
        people: [person],
      }),
    ).toMatch(/between/);
    expect(
      lunchListProblem({ date: "2026-02-31", amount: 3000, people: [person] }),
    ).toMatch(/date/);
    expect(
      lunchListProblem({
        date: "2026-12-21",
        amount: 3000,
        people: [{ name: "Ali", phone: "12345" }],
      }),
    ).toMatch(/Ali has no valid phone/);
  });

  it("lets only a separate Finance person release", () => {
    const list = {
      status: "pending_finance",
      createdBy: "Admin@x.com",
      approvedBy: "admin@x.com",
      people: 4,
    };
    expect(lunchActions(list, "fin@x.com", true)).toEqual({
      canRelease: true,
      canReject: true,
      note: null,
    });
    expect(lunchActions(list, "admin@x.com", true).canRelease).toBe(false);
    expect(lunchActions(list, "admin@x.com", true).canReject).toBe(true);
    expect(lunchActions(list, "fin@x.com", false)).toEqual({
      canRelease: false,
      canReject: false,
      note: null,
    });
    expect(
      lunchActions({ ...list, status: "completed" }, "fin@x.com", true),
    ).toEqual({ canRelease: false, canReject: false, note: null });
    expect(
      lunchActions({ ...list, status: "releasing" }, "fin@x.com", true)
        .canRelease,
    ).toBe(false);
    expect(
      lunchActions({ ...list, people: 0 }, "fin@x.com", true).canRelease,
    ).toBe(false);
  });

  it("never reports an unknown release as failed or safe to repeat", () => {
    expect(lunchReleaseLine(null)).toEqual({
      ok: false,
      message: expect.stringMatching(/could not tell.*do not release it again/),
    });
    expect(lunchReleaseLine({ ok: true, sent: 3, failed: 0 }).message).toBe(
      "Lunch money sent to 3 people.",
    );
    expect(lunchReleaseLine({ ok: true, sent: 1, failed: 2 }).message).toMatch(
      /Sent to 1 person; 2 people not sent/,
    );
    expect(
      lunchReleaseLine({
        ok: false,
        error: "This list is not waiting for Finance release",
      }).message,
    ).toBe("This list is not waiting for Finance release");
    expect(lunchReleaseLine({ ok: false, error: '{"code":500}' }).message).toBe(
      "The lunch money was not released.",
    );
  });

  it("names per diem states as the website does", () => {
    expect(perDiemState("draft", null)).toBe("Not handed in");
    expect(perDiemState("pending", null)).toBe("Waiting for Admin");
    expect(perDiemState("pending", "2026-12-01")).toBe(
      "Approved, waiting for Finance",
    );
    expect(perDiemState("awarded", "2026-12-01")).toBe("Paid to wallet");
  });
});
