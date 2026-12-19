import { describe, expect, it } from "vitest";

import { pinProblem, recoveryOutcome, resetCodeOutcome, vaultState, vaultStep } from "./vaultPin";

const now = new Date("2026-12-19T08:00:00Z");

describe("vault PIN rules", () => {
  it("accepts only six digits and refuses the obvious ones", () => {
    expect(pinProblem("482915")).toBeNull();
    expect(pinProblem("48291")).toBe("PIN must be exactly 6 digits.");
    expect(pinProblem("48291a")).toBe("PIN must be exactly 6 digits.");
    expect(pinProblem("123456")).toBe("Please choose a less obvious PIN.");
    expect(pinProblem("777777")).toBe("Please choose a less obvious PIN.");
  });

  it("reads the vault status and drops a lock that has already ended", () => {
    expect(vaultState({ ok: true, has_pin: true, locked_until: "2026-12-19T08:10:00+00:00", server_unlocked: false }, now)).toEqual({
      hasPin: true,
      lockedUntil: "2026-12-19T08:10:00.000Z",
      serverUnlocked: false,
    });
    expect(vaultState({ ok: true, has_pin: true, locked_until: "2026-12-19T07:00:00+00:00", server_unlocked: true }, now)).toEqual({
      hasPin: true,
      lockedUntil: null,
      serverUnlocked: true,
    });
    expect(vaultState({ ok: true, has_pin: false, locked_until: null }, now)).toEqual({ hasPin: false, lockedUntil: null, serverUnlocked: false });
    expect(vaultState({ ok: false, error: "NOT_AUTHENTICATED" }, now)).toBeNull();
  });

  it("keeps the routine's own words for a wrong PIN and a lock", () => {
    expect(vaultStep({ ok: true }, "Vault open.", "x")).toEqual({ ok: true, message: "Vault open.", lockedUntil: null });
    expect(vaultStep({ ok: false, error: "WRONG_PIN", message: "Wrong PIN. 3 tries left." }, "x", "fallback")).toEqual({
      ok: false,
      message: "Wrong PIN. 3 tries left.",
      lockedUntil: null,
    });
    expect(vaultStep({ ok: false, error: "LOCKED", locked_until: "2026-12-19T08:15:00Z", message: "Too many wrong tries. Your vault is locked for 15 minutes." }, "x", "fallback").lockedUntil).toBe("2026-12-19T08:15:00.000Z");
    expect(vaultStep(null, "x", "Could not check that PIN. Try again.").message).toBe("Could not check that PIN. Try again.");
  });

  it("says a reset code was sent only when it reached a phone or an email", () => {
    expect(resetCodeOutcome({ ok: true, smsSent: 1, emailSent: 2 })).toEqual({ ok: true, message: "Reset code sent: check your phone (1 text) and email (2). It expires in 10 minutes." });
    expect(resetCodeOutcome({ ok: true, smsSent: 0, emailSent: 0 }).ok).toBe(false);
    expect(resetCodeOutcome({ ok: false, message: "Too many reset codes requested. Please wait 15 minutes." })).toEqual({ ok: false, message: "Too many reset codes requested. Please wait 15 minutes." });
    expect(resetCodeOutcome(null).ok).toBe(false);
  });

  it("reports the recovery fee that was really taken, and nothing on failure", () => {
    expect(recoveryOutcome({ ok: true, pin: "480215", fee: 1000, overdraft: false, smsSent: 1, emailSent: 1 })).toEqual({
      ok: true,
      pin: "480215",
      fee: 1000,
      overdraft: false,
      message: "UGX 1,000 was taken from your wallet. Your PIN was also sent by text (1) and email (1).",
    });
    expect(recoveryOutcome({ ok: true, pin: "480215", fee: 1500, overdraft: true })).toMatchObject({ ok: true, fee: 1500, overdraft: true, message: "UGX 1,500 was charged as an overdraft. Your wallet is now negative and will be repaid from your next deposits." });
    expect(recoveryOutcome({ ok: false, message: "You have recovered your PIN 3 times today. Try again tomorrow." })).toEqual({ ok: false, pin: null, fee: 0, overdraft: false, message: "You have recovered your PIN 3 times today. Try again tomorrow." });
    expect(recoveryOutcome({ ok: true })).toMatchObject({ ok: false, pin: null });
  });
});
