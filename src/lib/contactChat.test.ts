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

import { asksForPerson, assistantBrief, closingEmail, fallbackSummary, readAssistantAnswer, ticketNumber, QUICK_QUESTIONS as FACTS } from "./contactChat";

describe("contact chat assistant and ending", () => {
  it("hands over at once when the visitor asks for a person", () => {
    expect(asksForPerson("Can I talk to a person please")).toBe(true);
    expect(asksForPerson("connect me to an administrator")).toBe(true);
    expect(asksForPerson("I need a live agent")).toBe(true);
    expect(asksForPerson("I forgot my password")).toBe(false);
  });

  it("gives the assistant only the saved answers and forbids asking for codes", () => {
    const brief = assistantBrief();
    for (const fact of FACTS) expect(brief).toContain(fact.answer);
    expect(brief).toContain("Never ask for a password, PIN or verification code");
  });

  it("treats an unreadable assistant reply as no answer", () => {
    expect(readAssistantAnswer('{"answer":"Use Forgot your password.","handover":false}')).toEqual({ answer: "Use Forgot your password.", handover: false });
    expect(readAssistantAnswer('{"answer":"","handover":false}')).toBeNull();
    expect(readAssistantAnswer('{"answer":"Hello"}')).toBeNull();
    expect(readAssistantAnswer("not json")).toBeNull();
  });

  it("writes the closing email with the ticket, who ended it and why", () => {
    const ticket = ticketNumber("0a1b2c3d-1111-2222-3333-444455556666");
    expect(ticket).toBe("CH-0A1B2C3D");
    const mail = closingEmail({ visitorName: "Mary", ticket, closedBy: "Bwambale Denis", reason: "inactivity", summary: fallbackSummary("I cannot sign in | help") });
    expect(mail.title).toContain("CH-0A1B2C3D");
    expect(mail.message).toContain("ended by Bwambale because there was no reply");
    expect(mail.message).toContain("Status | Closed");
    expect(mail.message).toContain('You asked: "I cannot sign in / help"');
    expect(closingEmail({ visitorName: "Mary", ticket, closedBy: "Kelvis Fauza", reason: "resolved", summary: "x" }).message).toContain("ended by Kelvis.");
  });
});
