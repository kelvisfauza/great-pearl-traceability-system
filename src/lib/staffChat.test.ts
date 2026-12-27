import { describe, expect, it } from "vitest";

import { callerGaveUp, ringIsStale, callFinish, callLogLabel, callLogOutcome, callSeconds, callStateLabel, conversationTitle, messageProblem, messageText, MESSAGE_MAX, ATTACHMENT_MAX_BYTES, attachmentPath, attachmentPathOf, attachmentProblem, groupCallProblem, GROUP_CALL_LIMIT, lastSeenLabel, withAway, deleteProblem, isReaction, reactionSummary, replyPreview, afterClear, searchPattern, callTextOnMiss, callTextOnPlace, callTextWords, reportProblem, REPORT_REASONS, REPORT_REASON_LABEL } from "./staffChat";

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

  it("names an attachment instead of showing its saved link", () => {
    expect(messageText("image", "https://x/storage/v1/object/sign/chat-attachments/u/1.png?token=t")).toBe("Photo");
    expect(messageText("file", "https://x/…", "Contract.pdf")).toBe("Contract.pdf");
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

describe("chat attachments", () => {
  it("accepts photos, PDF, Word and text files up to 10 MB and nothing else", () => {
    expect(attachmentProblem({ name: "a.jpg", mime: "image/jpeg", bytes: 2_000_000 })).toBeNull();
    expect(attachmentProblem({ name: "a.pdf", mime: "application/pdf", bytes: 10 })).toBeNull();
    expect(attachmentProblem({ name: "a.docx", mime: "", bytes: 10 })).toBeNull();
    expect(attachmentProblem({ name: "a.exe", mime: "application/octet-stream", bytes: 10 })).toBe("Only photos, PDF, Word and text files can be attached.");
    expect(attachmentProblem({ name: "a.jpg", mime: "image/jpeg", bytes: ATTACHMENT_MAX_BYTES + 1 })).toBe("This file is larger than 10 MB. Choose a smaller one.");
    expect(attachmentProblem({ name: "a.jpg", mime: "image/jpeg", bytes: 0 })).toBe("This file is empty.");
  });

  it("keeps an upload inside the sender's own folder and reads it back from the saved link", () => {
    expect(attachmentPath("user-1", "My Photo.JPG", 1700)).toBe("user-1/1700.jpg");
    expect(attachmentPathOf("https://p.supabase.co/storage/v1/object/sign/chat-attachments/user-1/1700.jpg?token=abc")).toBe("user-1/1700.jpg");
    expect(attachmentPathOf("https://example.com/elsewhere.jpg")).toBeNull();
    expect(attachmentPathOf("https://p.supabase.co/storage/v1/object/sign/chat-attachments/a/%2E%2E/b.jpg?token=abc")).toBeNull();
  });
});

describe("last seen", () => {
  const now = new Date("2026-12-21T11:00:00Z"); // 14:00 in Uganda
  it("says online within two minutes and the time otherwise, in Uganda time", () => {
    expect(lastSeenLabel("online", "2026-12-21T10:59:00Z", now)).toEqual({ online: true, label: "online" });
    expect(lastSeenLabel("offline", "2026-12-21T10:59:00Z", now)).toEqual({ online: false, label: "last seen today at 13:59" });
    expect(lastSeenLabel("online", "2026-12-21T08:05:00Z", now).label).toBe("last seen today at 11:05");
    expect(lastSeenLabel("online", "2026-12-20T15:30:00Z", now).label).toBe("last seen yesterday at 18:30");
    expect(lastSeenLabel("online", "2026-12-01T09:00:00Z", now).label).toBe("last seen 1 Dec 2026");
    expect(lastSeenLabel(null, null, now)).toEqual({ online: false, label: "last seen a while ago" });
  });
});

describe("group calls", () => {
  it("needs someone else and allows at most eight people with the caller", () => {
    expect(groupCallProblem("me", ["me"])).toBe("Choose at least one colleague to call.");
    expect(groupCallProblem("me", ["a", "a", "b"])).toBeNull();
    expect(groupCallProblem("me", Array.from({ length: GROUP_CALL_LIMIT - 1 }, (_, i) => `p${i}`))).toBeNull();
    expect(groupCallProblem("me", Array.from({ length: GROUP_CALL_LIMIT }, (_, i) => `p${i}`))).toBe("A group call can have at most 8 people.");
  });
});

describe("away", () => {
  const lastSeen = { online: false, label: "last seen today at 13:20" };
  it("shows a colleague signed in on a phone that can ring as away, not offline", () => {
    expect(withAway(lastSeen, true)).toEqual({ online: false, label: "away" });
  });
  it("keeps online as online and a colleague with no such phone on their last-seen line", () => {
    expect(withAway({ online: true, label: "online" }, true)).toEqual({ online: true, label: "online" });
    expect(withAway(lastSeen, false)).toEqual(lastSeen);
  });
});

describe("replies, reactions, deleting and voice notes", () => {
  it("lets anyone delete a message for themselves but only its sender delete it for everyone", () => {
    const mine = { sender_id: "me", systemLine: false };
    const theirs = { sender_id: "alex", systemLine: false };
    expect(deleteProblem(theirs, "me", "me")).toBeNull();
    expect(deleteProblem(mine, "me", "everyone")).toBeNull();
    expect(deleteProblem(theirs, "me", "everyone")).toBe("Only the person who sent a message can delete it for everyone.");
    expect(deleteProblem({ sender_id: "me", systemLine: true }, "me", "everyone")).toBe("A call line cannot be deleted for everyone.");
  });

  it("lets a person report only what someone else wrote", () => {
    expect(reportProblem({ sender_id: "alex", systemLine: false }, "me")).toBeNull();
    expect(reportProblem({ sender_id: "me", systemLine: false }, "me")).toBe("You cannot report your own message.");
    expect(reportProblem({ sender_id: "alex", systemLine: true }, "me")).toBe("A call line cannot be reported.");
    expect(REPORT_REASONS.every((reason) => REPORT_REASON_LABEL[reason].length > 0)).toBe(true);
  });

  it("accepts only the reactions offered and counts one per person", () => {
    expect(isReaction("👍")).toBe(true);
    expect(isReaction("hello")).toBe(false);
    expect(reactionSummary([{ user_id: "me", emoji: "👍" }, { user_id: "alex", emoji: "👍" }, { user_id: "ben", emoji: "❤️" }], "me")).toEqual([
      { emoji: "👍", count: 2, mine: true },
      { emoji: "❤️", count: 1, mine: false },
    ]);
  });

  it("accepts a voice note and names it in lists and quotes", () => {
    expect(attachmentProblem({ name: "voice-1.m4a", mime: "audio/mp4", bytes: 40_000 })).toBeNull();
    expect(attachmentProblem({ name: "clip.mp4", mime: "video/mp4", bytes: 40_000 })).not.toBeNull();
    expect(messageText("file", "https://x/…", "voice-1.m4a", "audio/mp4")).toBe("Voice message");
    expect(replyPreview("text", "  Lot 14\n is ready ")).toBe("Lot 14 is ready");
    expect(replyPreview("image", "https://x/…")).toBe("Photo");
  });
});

describe("clearing a chat", () => {
  it("hides what was saved up to the moment it was cleared and shows what came after", () => {
    const cleared = "2026-12-25T08:00:00.000Z";
    expect(afterClear("2026-12-25T07:59:59.000Z", cleared)).toBe(false);
    expect(afterClear("2026-12-25T08:00:00.000Z", cleared)).toBe(false);
    expect(afterClear("2026-12-25T08:00:01.000Z", cleared)).toBe(true);
  });
  it("shows everything in a chat that was never cleared", () => {
    expect(afterClear("2020-01-01T00:00:00.000Z", null)).toBe(true);
    expect(afterClear("2020-01-01T00:00:00.000Z", undefined)).toBe(true);
  });
  it("searches for the typed words as they are", () => {
    expect(searchPattern("  100% sure_ ")).toBe("%100\\% sure\\_%");
  });
});

describe("call texts", () => {
  it("texts an incoming call only to someone away from the app, and a missed call to someone signed in nowhere", () => {
    expect(callTextOnPlace("online")).toBeNull();
    expect(callTextOnPlace("phone")).toBe("incoming");
    expect(callTextOnPlace("offline")).toBe("missed");
    expect(callTextOnPlace(null)).toBeNull();
  });
  it("texts a missed call once: not after an incoming-call text, an answered call or a declined one", () => {
    const rang = { answered_at: null, status: "missed" };
    expect(callTextOnMiss(rang, "online")).toBe("missed");
    expect(callTextOnMiss(rang, "phone")).toBeNull();
    expect(callTextOnMiss({ answered_at: "2026-12-25T05:00:00Z", status: "ended" }, "online")).toBeNull();
    expect(callTextOnMiss({ answered_at: null, status: "declined" }, "online")).toBeNull();
  });
  it("says who is calling and names no text service", () => {
    expect(callTextWords("incoming", "Alex Tumwine")).toBe("Great Agro: You have an incoming call from Alex Tumwine on the app. Open the app to answer.");
    expect(callTextWords("missed", " ")).toBe("Great Agro: You missed a call from a colleague on the app. Open the app to call back.");
  });
});

describe("a caller who gives up", () => {
  const now = new Date("2026-12-25T09:00:00Z");
  const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();

  it("stops a call ringing that nobody closed", () => {
    expect(ringIsStale({ status: "ringing", started_at: ago(20) }, now)).toBe(false);
    expect(ringIsStale({ status: "ringing", started_at: ago(61) }, now)).toBe(true);
    expect(ringIsStale({ status: "active", started_at: ago(600) }, now)).toBe(false);
  });

  it("tells the other phone only about a call that ended unanswered, and only just after", () => {
    expect(callerGaveUp({ status: "ended", answered_at: null, ended_at: ago(2) }, now)).toBe(true);
    expect(callerGaveUp({ status: "missed", answered_at: null, ended_at: ago(2) }, now)).toBe(true);
    expect(callerGaveUp({ status: "ended", answered_at: ago(30), ended_at: ago(2) }, now)).toBe(false);
    expect(callerGaveUp({ status: "declined", answered_at: null, ended_at: ago(2) }, now)).toBe(false);
    expect(callerGaveUp({ status: "ringing", answered_at: null, ended_at: null }, now)).toBe(false);
    expect(callerGaveUp({ status: "ended", answered_at: null, ended_at: ago(600) }, now)).toBe(false);
  });
});
