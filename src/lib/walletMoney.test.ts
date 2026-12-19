import { describe, expect, it } from "vitest";

import { depositNumber, depositProblem, isKampalaSunday, mobileMoneyNumber, withdrawalPause, withdrawalQuote, withdrawalRoom } from "./walletMoney";

const position = { balance: 100_000, pending: 0, hasLoan: false, overdraft: 0, locked: 0, usedAgainstLock: null };
const noLimits = { perTransaction: null, daily: null };

describe("how much can be withdrawn", () => {
  it("is the wallet less what is already promised, plus approved overdraft", () => {
    expect(withdrawalRoom({ ...position, pending: 27_000 })).toBe(73_000);
    expect(withdrawalRoom({ ...position, overdraft: 50_000 })).toBe(150_000);
  });

  it("keeps UGX 10,000 back for someone with a loan and little overdraft", () => {
    expect(withdrawalRoom({ ...position, hasLoan: true })).toBe(90_000);
    expect(withdrawalRoom({ ...position, hasLoan: true, overdraft: 10_000 })).toBe(110_000);
  });

  it("never pays out locked money, and counts overdraft already used against the lock", () => {
    expect(withdrawalRoom({ ...position, locked: 60_000 })).toBe(40_000);
    expect(withdrawalRoom({ ...position, locked: 60_000, overdraft: 50_000, usedAgainstLock: 20_000 })).toBe(70_000);
    // Usage that could not be read offers no overdraft rather than an amount the payment would refuse.
    expect(withdrawalRoom({ ...position, locked: 60_000, overdraft: 50_000, usedAgainstLock: null })).toBe(40_000);
  });

  it("offers no overdraft to a wallet that is already negative", () => {
    expect(withdrawalRoom({ ...position, balance: -5_000, overdraft: 50_000 })).toBe(0);
  });
});

describe("a withdrawal amount", () => {
  it("carries the existing service charge tiers", () => {
    expect(withdrawalQuote(30_000, 100_000, noLimits, 0)).toEqual({ charge: 1_600, total: 31_600, problem: null });
    expect(withdrawalQuote(60_000, 100_000, noLimits, 0).charge).toBe(1_600);
    expect(withdrawalQuote(60_001, 100_000, noLimits, 0).charge).toBe(2_200);
  });

  it("is refused below UGX 2,000 or when amount plus charge is more than the room", () => {
    expect(withdrawalQuote(1_999, 100_000, noLimits, 0).problem).toBe("Minimum withdrawal is UGX 2,000.");
    expect(withdrawalQuote(99_000, 100_000, noLimits, 0).problem).toBe("Not enough for the amount and its service charge. You can use up to UGX 100,000 in total.");
    expect(withdrawalQuote(97_800, 100_000, noLimits, 0).problem).toBeNull();
    expect(withdrawalQuote(2_000.5, 100_000, noLimits, 0).problem).toBe("Enter the amount in whole shillings.");
  });

  it("respects the limits set in Settings", () => {
    const limits = { perTransaction: 500_000, daily: 500_000 };
    expect(withdrawalQuote(500_001, 900_000, limits, 0).problem).toBe("Per-transaction limit is UGX 500,000. Please reduce the amount.");
    expect(withdrawalQuote(200_000, 900_000, limits, 350_000).problem).toBe("Daily limit is UGX 500,000. You have used UGX 350,000 today (remaining: UGX 150,000).");
    expect(withdrawalQuote(150_000, 900_000, limits, 350_000).problem).toBeNull();
  });
});

describe("numbers and closing rules", () => {
  it("accepts Ugandan mobile money numbers however they are typed", () => {
    expect(mobileMoneyNumber("0772 123 456")).toBe("0772123456");
    expect(mobileMoneyNumber("+256 761 234567")).toBe("256761234567");
    expect(mobileMoneyNumber("0712345678")).toBeNull();
    expect(mobileMoneyNumber("077212345")).toBeNull();
    expect(depositNumber("0772123456")).toBe("256772123456");
  });

  it("needs UGX 500 and a mobile money number for a deposit", () => {
    expect(depositProblem(499, "0772123456")).toBe("Minimum deposit is UGX 500.");
    expect(depositProblem(5_000, "12345")).toBe("Enter a valid MTN or Airtel Uganda number.");
    expect(depositProblem(5_000, "0772123456")).toBeNull();
  });

  it("follows the pause in Settings until its end time passes", () => {
    const now = new Date("2026-12-19T09:00:00Z");
    expect(withdrawalPause({ disabled: false, disabled_until: "2026-08-31T13:00", disabled_reason: "maintenance " }, now)).toBeNull();
    expect(withdrawalPause({ disabled: true, disabled_until: "2026-08-31T13:00", disabled_reason: "maintenance " }, now)).toBeNull();
    expect(withdrawalPause({ disabled: true, disabled_until: "2026-12-20T13:00", disabled_reason: "maintenance " }, now)).toBe("maintenance");
    expect(withdrawalPause({ disabled: true }, now)).toBe("Withdrawals are temporarily paused. Please try again later.");
  });

  it("knows Sunday in Uganda", () => {
    expect(isKampalaSunday(new Date("2026-12-19T21:30:00Z"))).toBe(true);
    expect(isKampalaSunday(new Date("2026-12-19T20:30:00Z"))).toBe(false);
  });
});
