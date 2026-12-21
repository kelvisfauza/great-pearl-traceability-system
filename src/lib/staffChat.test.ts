import { describe, expect, it } from "vitest";

import { callFinish, callLogLabel, callLogOutcome, callSeconds, callStateLabel, conversationTitle, messageProblem, messageText, MESSAGE_MAX } from "./staffChat";

const call = (over: Partial<{ status: string; answered_at: string | null; ended_at: string | null }> = {}) => ({ caller_id: "me", callee_id: "alex", status: "ringing", answered_at: null, ended_at: null, ...over });

describe("staff messages", () => {
  it("refuses an empty or over-long message", () => {
    expect(messageProblem("   ")).toBe("Write a message first.");
    expect(messageProblem("x".repeat(MESSAGE_MAX + 1))).toContain("2,000");
    expect(messageProblem("Lot 14 is ready")).toBeNull();
  });

  it("names a private chat after the other person and a group by its name", () => {
    expect(conversationTitle("direct", null, ["Alex Practice"])).toBe("Alex Practice");
    expect(conversationTitle("group", "Store team", ["Alex", "Ben"])).toBe("Store team");
    expect(conversationTitle("group", " ", ["Alex"])).toBe("Group chat");
  });

  it("points attachments to the website instead of showing a file path", () => {
    expect(messageText("image", "chat/1/photo.png")).toBe("Photo (open it on the website)");
    expect(messageText("text", "Hello")).toBe("Hello");
  });
});

describe("staff voice calls", () => {
  it("writes the same conversation lines as the website", () => {
    expect(callLogLabel("audio", "missed", null)).toBe("📞 Missed audio call");
    expect(callLogLabel("audio", "declined", null)).toBe("📞 Voice call declined");
    expect(callLogLabel("audio", "ended", 75)).toBe("📞 Voice call · 1:15");
    expect(callLogLabel("video", "ended", null)).toBe("📞 Video call");
  });

  it("lets only the person called decline and only the caller report no answer", () => {
    expect(callFinish(call(), "alex", "declined")).toEqual({ change: "declined" });
    expect(callFinish(call(), "me", "declined")).toEqual({ problem: "Only the person being called can decline." });
    expect(callFinish(call(), "me", "missed")).toEqual({ change: "missed" });
    expect(callFinish(call(), "alex", "missed")).toEqual({ problem: "Only the caller can report an unanswered call." });
    expect(callFinish(call(), "stranger", "ended")).toEqual({ problem: "This call is not yours." });
  });

  it("never rewrites a call that is already over, and never reports an answered call as missed", () => {
    expect(callFinish(call({ status: "declined" }), "me", "ended")).toEqual({ change: null });
    expect(callFinish(call({ status: "active" }), "me", "missed")).toEqual({ change: "ended" });
    expect(callFinish(call(), "alex", "ended")).toEqual({ change: "declined" });
    expect(callFinish(call({ status: "active" }), "alex", "ended")).toEqual({ change: "ended" });
  });

  it("works out how long a call lasted and how it reads in each person's list", () => {
    const talked = call({ status: "ended", answered_at: "2026-12-21T10:00:00Z", ended_at: "2026-12-21T10:02:05Z" });
    expect(callSeconds(talked)).toBe(125);
    expect(callStateLabel(talked, "me")).toEqual({ label: "Voice call, 2:05", missed: false });
    expect(callLogOutcome(talked)).toBe("ended");
    const unanswered = call({ status: "missed", ended_at: "2026-12-21T10:00:20Z" });
    expect(callStateLabel(unanswered, "me")).toEqual({ label: "No answer", missed: false });
    expect(callStateLabel(unanswered, "alex")).toEqual({ label: "Missed call", missed: true });
    expect(callLogOutcome(call({ status: "ended" }))).toBe("missed");
  });
});
