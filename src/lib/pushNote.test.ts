import { describe, expect, it } from "vitest";

import { pushMessage, pushWords, ringChannelFor, tokenIsStale } from "./pushNote";

describe("what a closed phone is told", () => {
  it("rings on the ringing channel with Answer and Decline, and gives up after 45 seconds", () => {
    const { message } = pushMessage("phone-1", { kind: "call", callId: "c1", from: "Alex", video: false, group: false });
    expect(message.token).toBe("phone-1");
    // Data alone: an ordinary notification would be shown by Android without the buttons.
    expect("notification" in message).toBe(false);
    expect(message.android).toEqual({ priority: "HIGH", ttl: "45s" });
    expect(message.data).toMatchObject({ title: "Alex", message: "Incoming voice call", channelId: "ring", categoryId: "call", tag: "call-c1" });
    expect(JSON.parse(String(message.data["body"]))).toEqual({ type: "call", callId: "c1", name: "Alex", video: false, group: false, lov: { kind: "call", id: "c1" } });
  });

  it("names a video and a group call", () => {
    expect(pushWords({ kind: "call", callId: "c1", from: "Alex", video: true, group: false }).body).toBe("Incoming video call");
    expect(pushWords({ kind: "call", callId: "c1", from: "Alex", video: true, group: true })).toEqual({ title: "Group call", body: "Alex is calling you on video." });
  });

  it("never carries the words of a message", () => {
    const { message } = pushMessage("phone-1", { kind: "message", conversationId: "chat-9", from: "Alex" });
    expect("notification" in message && message.notification).toEqual({ title: "Alex", body: "Sent you a message. Open the app to read it." });
    expect("notification" in message.android && message.android.notification.channel_id).toBe("message");
    expect(message.data).toEqual({ type: "message", conversationId: "chat-9" });
  });

  it("forgets a phone Firebase no longer knows, and keeps one after a passing failure", () => {
    expect(tokenIsStale(404, "")).toBe(true);
    expect(tokenIsStale(400, '{"error":{"status":"INVALID_ARGUMENT","message":"The registration token is not a valid FCM registration token"}}')).toBe(true);
    // An alert Firebase refused for its own contents keeps the phone: forgetting it would show the person as offline.
    expect(tokenIsStale(400, '{"error":{"status":"INVALID_ARGUMENT","message":"Invalid value at message.data"}}')).toBe(false);
    expect(tokenIsStale(429, "quota")).toBe(false);
    expect(tokenIsStale(503, "UNAVAILABLE")).toBe(false);
  });

  it("rings an updated phone on the louder ringtone and an older phone on the one it has", () => {
    const note = { kind: "call", callId: "c1", from: "Alex", video: false, group: false } as const;
    expect(pushMessage("phone-1", note, "calls-loud").message.data).toMatchObject({ channelId: "calls-loud" });
    expect(pushMessage("phone-1", note).message.data).toMatchObject({ channelId: "ring" });
    expect(ringChannelFor(null)).toBe("ring");
    // A name the server does not know never reaches a phone: a ring on a channel the phone lacks would be silent.
    expect(ringChannelFor("made-up")).toBe("ring");
  });
});
