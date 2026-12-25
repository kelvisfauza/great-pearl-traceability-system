import { describe, expect, it } from "vitest";

import { alertPreview, appleCallPush, applePush, appleTokenIsStale, pushMessage, pushWords, ringChannelFor, splitIphones, tokenIsStale } from "./pushNote";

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

  it("shows the words of a message with Reply, one alert per conversation", () => {
    const { message } = pushMessage("phone-1", { kind: "message", conversationId: "chat-9", from: "Alex", text: "  The truck\n has left " });
    // Data alone, so the app draws the alert and can put Reply on it.
    expect("notification" in message).toBe(false);
    expect(message.data).toMatchObject({ title: "Alex", message: "The truck has left", channelId: "message", categoryId: "message", tag: "chat-chat-9" });
    expect(JSON.parse(String(message.data["body"]))).toEqual({ type: "message", conversationId: "chat-9", lov: { kind: "message", id: "chat-9" } });
    expect(pushWords({ kind: "message", conversationId: "chat-9", from: "Alex" }).body).toBe("Sent you a message. Open the app to read it.");
    expect(alertPreview("x".repeat(400)).length).toBe(180);
  });

  it("shows a system notification as written, on its own channel", () => {
    const { message } = pushMessage("phone-1", { kind: "notice", id: "n1", title: "Announcement", body: "Office closes at 3 PM." });
    expect(message.data).toMatchObject({ title: "Announcement", message: "Office closes at 3 PM.", channelId: "notice", tag: "notice-n1" });
    expect("categoryId" in message.data).toBe(false);
    expect(JSON.parse(String(message.data["body"]))).toEqual({ type: "notice", id: "n1", lov: { kind: "notice", id: "n1" } });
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

describe("what a closed iPhone is told", () => {
  it("rings with the bundled ringtone and Answer and Decline, and gives up after 45 seconds", () => {
    const push = applePush({ kind: "call", callId: "c1", from: "Alex", video: false, group: false });
    expect(push.payload.aps).toMatchObject({ alert: { title: "Alex", body: "Incoming voice call" }, sound: "call_ringtone.wav", category: "call" });
    // The app reads `body` as it is, not as text.
    expect(push.payload.body).toEqual({ type: "call", callId: "c1", name: "Alex", video: false, group: false, lov: { kind: "call", id: "c1" } });
    expect(push).toMatchObject({ collapseId: "call-c1", expiresIn: 45 });
  });

  it("replaces the ringing alert with a quiet missed call when the caller gives up", () => {
    const push = applePush({ kind: "callOver", callId: "c1", from: "Alex" });
    expect(push.collapseId).toBe(applePush({ kind: "call", callId: "c1", from: "Alex", video: false, group: false }).collapseId);
    expect(push.payload.aps).toEqual({ alert: { title: "Missed call", body: "Alex called you." }, "thread-id": "calls" });
  });

  it("replaces an Android phone's ringing alert too, with no ringtone and no buttons", () => {
    const ring = pushMessage("t", { kind: "call", callId: "c1", from: "Alex", video: false, group: false }, "calls-loud").message;
    const over = pushMessage("t", { kind: "callOver", callId: "c1", from: "Alex" }, "calls-loud").message;
    expect(over.data).toMatchObject({ title: "Missed call", message: "Alex called you.", channelId: "message", tag: ring.data.tag });
    expect(over.data).not.toHaveProperty("categoryId");
  });

  it("shows a message with Reply and a notification as written", () => {
    const message = applePush({ kind: "message", conversationId: "chat-9", from: "Alex", text: "The truck has left" });
    expect(message.payload.aps).toMatchObject({ alert: { title: "Alex", body: "The truck has left" }, category: "message" });
    expect(message.payload.body).toEqual({ type: "message", conversationId: "chat-9", lov: { kind: "message", id: "chat-9" } });
    const notice = applePush({ kind: "notice", id: "n1", title: "Announcement", body: "Office closes at 3 PM." });
    expect(notice.payload.aps).toMatchObject({ alert: { title: "Announcement", body: "Office closes at 3 PM." } });
    expect("category" in notice.payload.aps).toBe(false);
    expect(applePush({ kind: "approval", ref: "wd:1", title: "Withdrawal" }).payload.body).toEqual({ type: "approval", ref: "wd:1" });
  });

  it("forgets an iPhone Apple no longer knows, and keeps one after a passing failure", () => {
    expect(appleTokenIsStale(410, "Unregistered")).toBe(true);
    expect(appleTokenIsStale(400, "BadDeviceToken")).toBe(true);
    expect(appleTokenIsStale(400, "BadCollapseId")).toBe(false);
    expect(appleTokenIsStale(403, "InvalidProviderToken")).toBe(false);
    expect(appleTokenIsStale(0, "timeout")).toBe(false);
  });
});

describe("a call on the iPhone's own call screen", () => {
  const call = { kind: "call", callId: "c1", from: " Alex ", video: true, group: false } as const;

  it("goes to the calling address with who is calling, and is tried once", () => {
    const push = appleCallPush(call);
    expect(push.voip).toBe(true);
    expect(push.expiresIn).toBe(0);
    expect(push.payload).toEqual({ aps: {}, callId: "c1", name: "Alex", video: true, group: false });
  });

  it("names a caller whose name is missing", () => {
    expect(appleCallPush({ ...call, from: "" }).payload.name).toBe("A colleague");
  });

  it("uses the call screen only on iPhones that saved a calling address; the rest keep the ringing alert", () => {
    const phones = [{ token: "a", voip_token: "v1" }, { token: "b", voip_token: null }, { token: "c" }];
    const split = splitIphones(phones, call);
    expect(split.callScreen.map((phone) => phone.token)).toEqual(["a"]);
    expect(split.alert.map((phone) => phone.token)).toEqual(["b", "c"]);
  });

  it("never sends a message, a notification or a missed call to the call screen", () => {
    const phones = [{ token: "a", voip_token: "v1" }];
    expect(splitIphones(phones, { kind: "message", conversationId: "x", from: "Alex" })).toEqual({ callScreen: [], alert: phones });
    expect(splitIphones(phones, { kind: "callOver", callId: "c1", from: "Alex" })).toEqual({ callScreen: [], alert: phones });
  });
});
