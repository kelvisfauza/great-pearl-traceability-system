import { describe, expect, it } from "vitest";

import { pushMessage, pushWords, tokenIsStale } from "./pushNote";

describe("what a closed phone is told", () => {
  it("rings on the ringing channel and gives up after 45 seconds", () => {
    const { message } = pushMessage("phone-1", { kind: "call", callId: "c1", from: "Alex", video: false, group: false });
    expect(message.token).toBe("phone-1");
    expect(message.notification).toEqual({ title: "Alex", body: "Incoming voice call" });
    expect(message.android.priority).toBe("HIGH");
    expect(message.android.ttl).toBe("45s");
    expect(message.android.notification.channel_id).toBe("ring");
    expect(message.data).toEqual({ type: "call", callId: "c1", video: "false", group: "false" });
  });

  it("names a video and a group call", () => {
    expect(pushWords({ kind: "call", callId: "c1", from: "Alex", video: true, group: false }).body).toBe("Incoming video call");
    expect(pushWords({ kind: "call", callId: "c1", from: "Alex", video: true, group: true })).toEqual({ title: "Group call", body: "Alex is calling you on video." });
  });

  it("never carries the words of a message", () => {
    const { message } = pushMessage("phone-1", { kind: "message", conversationId: "chat-9", from: "Alex" });
    expect(message.notification).toEqual({ title: "Alex", body: "Sent you a message. Open the app to read it." });
    expect(message.android.notification.channel_id).toBe("message");
    expect(message.data).toEqual({ type: "message", conversationId: "chat-9" });
  });

  it("forgets a phone Firebase no longer knows, and keeps one after a passing failure", () => {
    expect(tokenIsStale(404, "")).toBe(true);
    expect(tokenIsStale(400, '{"error":{"status":"INVALID_ARGUMENT"}}')).toBe(true);
    expect(tokenIsStale(429, "quota")).toBe(false);
    expect(tokenIsStale(503, "UNAVAILABLE")).toBe(false);
  });
});
