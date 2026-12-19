import { describe, expect, it } from "vitest";

import { reminderOutcome, reminderProblem, smsParts } from "./procurementReminder";

describe("supplier reminder texts", () => {
  it("needs a message of at most 900 characters with no code or password", () => {
    expect(reminderProblem("  ")).toBe("Type the message to send.");
    expect(reminderProblem("a".repeat(901))).toBe("Keep the message under 900 characters.");
    expect(reminderProblem("Your code is 1234")).toBe("A reminder cannot mention a code or a password.");
    expect(reminderProblem("Dear Bukonzo Growers, please call procurement.")).toBeNull();
  });

  it("counts the texts a message takes", () => {
    expect(smsParts("")).toBe(1);
    expect(smsParts("a".repeat(160))).toBe(1);
    expect(smsParts("a".repeat(161))).toBe(2);
  });

  it("only calls a reminder sent when the service sent it", () => {
    expect(reminderOutcome({ success: true }, "Bukonzo Growers")).toEqual({ ok: true, message: "Reminder sent to Bukonzo Growers." });
    expect(reminderOutcome({ success: true, deduplicated: true, reason: "Same message already sent within 20 hours." }, "A")).toEqual({
      ok: false,
      message: "Not sent: Same message already sent within 20 hours.",
    });
    expect(reminderOutcome({ success: false, error: "Use the saved-event notification workflow for this message." }, "A").message).toBe(
      "Only administrators, HR and Finance can send reminder texts.",
    );
    expect(reminderOutcome(null, "A")).toEqual({ ok: false, message: "The reminder to A could not be sent. Try again, or call them." });
  });
});
