import { describe, expect, it } from "vitest";

import { cleanEmail, cleanMessage, detailsProblem, firstName, MESSAGE_MAX, messageProblem, QUICK_QUESTIONS } from "./contactChat";

describe("contact chat rules", () => {
  it("asks for a name and an email that can be replied to", () => {
    expect(detailsProblem("", "a@b.com")).toBe("Enter your name.");
    expect(detailsProblem("Jane", "not-an-email")).toBe("Enter an email address we can reply to.");
    expect(detailsProblem("Visit http://spam.example", "a@b.com")).toBe("Enter your name only.");
    expect(detailsProblem("  Jane   Doe ", " Jane@Example.com ")).toBeNull();
    expect(cleanEmail(" Jane@Example.com ")).toBe("jane@example.com");
  });

  it("refuses an empty or over-long message and tidies the rest", () => {
    expect(messageProblem("   ")).toBe("Write your message first.");
    expect(messageProblem("x".repeat(MESSAGE_MAX + 1))).not.toBeNull();
    expect(messageProblem("Hello")).toBeNull();
    expect(cleanMessage("Hi\r\n\r\n\r\n\r\nthere ")).toBe("Hi\n\nthere");
  });

  it("shows only a team member's first name", () => {
    expect(firstName("Musema Wyclif")).toBe("Musema");
    expect(firstName("")).toBeNull();
  });

  it("gives every quick question an answer and its own id", () => {
    expect(new Set(QUICK_QUESTIONS.map((q) => q.id)).size).toBe(QUICK_QUESTIONS.length);
    expect(QUICK_QUESTIONS.every((q) => q.question.trim() && q.answer.trim())).toBe(true);
  });
});
