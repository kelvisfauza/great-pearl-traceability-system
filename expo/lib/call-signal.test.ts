import { describe, expect, it } from "bun:test";

import { closeAgain, rungOut, callClock, callLine, ringTimeUp, SERVERS_RENEW_MS, SERVERS_USABLE_MS, serversDue, serversUsable, chatTime, noAnswerLine, RING_FOR_MS, ringsBack, readCandidate, readDescription, signalPayload, unreadAlert } from "./call-signal";

describe("connecting a call with the website", () => {
  it("reads an offer the way the website sends it", () => {
    expect(readDescription({ sdp: { type: "offer", sdp: "v=0" } }, "offer")).toEqual({ type: "offer", sdp: "v=0" });
    expect(readDescription({ offer: { sdp: "v=0" } }, "offer")).toEqual({ type: "offer", sdp: "v=0" });
    expect(readDescription({ sdp: "v=0" }, "answer")).toEqual({ type: "answer", sdp: "v=0" });
    expect(readDescription({}, "offer")).toBeNull();
  });

  it("reads a network candidate nested or flat", () => {
    expect(readCandidate({ candidate: { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 } })).toEqual({ candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 });
    expect(readCandidate({ candidateText: "candidate:2", sdp_mid: "0" })).toEqual({ candidate: "candidate:2", sdpMid: "0", sdpMLineIndex: null });
    expect(readCandidate({ candidate: " " })).toBeNull();
  });

  it("sends what the website's reader accepts", () => {
    const offer = signalPayload("offer", { description: { type: "offer", sdp: "v=0" } }, "me", "alex");
    expect(readDescription(offer, "offer")).toEqual({ type: "offer", sdp: "v=0" });
    expect(offer["from"]).toBe("me");
    expect(offer["to"]).toBe("alex");
    const ice = signalPayload("ice", { candidate: { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 } }, "me", "alex");
    expect(readCandidate(ice)).toEqual({ candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 });
  });
});

describe("call and message words", () => {
  it("shows a call's length as minutes and seconds", () => {
    expect(callClock(0)).toBe("0:00");
    expect(callClock(125)).toBe("2:05");
  });

  it("shows the hour for today, in Uganda time, and the day before that", () => {
    const now = new Date("2026-12-21T10:30:00Z");
    expect(chatTime("2026-12-21T06:05:00Z", now)).toBe("09:05");
    expect(chatTime("2026-12-20T18:00:00Z", now)).toBe("Yesterday");
    expect(chatTime("2026-12-01T06:47:00Z", now)).toBe("1 Dec");
  });

  it("alerts for unread messages only when first seen or when there are more", () => {
    expect(unreadAlert(null, 0)).toBeNull();
    expect(unreadAlert(null, 1)).toBe("You have 1 unread message");
    expect(unreadAlert(1, 1)).toBeNull();
    expect(unreadAlert(1, 3)).toBe("You have 3 unread messages");
    expect(unreadAlert(3, 2)).toBeNull();
  });
});

describe("waiting for a colleague to answer", () => {
  it("hangs up by itself after 30 seconds unanswered", () => {
    expect(RING_FOR_MS).toBe(30_000);
  });

  it("says Calling while the call is sent and Ringing once it has gone through", () => {
    expect(callLine("calling", false)).toBe("Calling");
    expect(callLine("calling", true)).toBe("Video calling");
    expect(callLine("ringing", false)).toBe("Ringing");
    expect(callLine("ringing", true)).toBe("Ringing");
    expect(callLine("connecting", false)).toBe("Connecting");
    expect(callLine("talking", false)).toBeNull();
  });

  it("plays the ringing tone only to the caller, and only until the call is answered", () => {
    expect(ringsBack("calling", true)).toBe(true);
    expect(ringsBack("ringing", true)).toBe(true);
    expect(ringsBack("connecting", true)).toBe(false);
    expect(ringsBack("talking", true)).toBe(false);
    expect(ringsBack("ringing", false)).toBe(false);
  });
});

describe("when nobody answers", () => {
  it("says the phone may be off when the colleague was only reachable on a closed phone", () => {
    expect(noAnswerLine("Alex", "phone")).toBe("Alex did not answer. Their phone may be off or without internet. Please try again later.");
    expect(noAnswerLine("Alex", "online")).toBe("Alex did not answer. Please try again later.");
    expect(noAnswerLine("Alex", undefined)).toBe("Alex did not answer. Please try again later.");
  });
});

describe("fast calls", () => {
  const NOW = 1_800_000_000_000;

  it("connects a colleague who answered just as the ringing time ran out", () => {
    expect(ringTimeUp("active")).toBe("connect");
  });

  it("counts a call nobody answered as missed", () => {
    expect(ringTimeUp("ringing")).toBe("missed");
    expect(ringTimeUp("declined")).toBe("missed");
    expect(ringTimeUp(null)).toBe("missed");
  });

  it("uses the connection details the phone holds only while they are recent", () => {
    expect(serversUsable(null, NOW)).toBe(false);
    expect(serversUsable(NOW - 60_000, NOW)).toBe(true);
    expect(serversUsable(NOW - SERVERS_USABLE_MS, NOW)).toBe(false);
    // A phone whose clock was set back does not trust what it holds.
    expect(serversUsable(NOW + 60_000, NOW)).toBe(false);
  });

  it("fetches the connection details again once they are due", () => {
    expect(serversDue(null, NOW)).toBe(true);
    expect(serversDue(NOW - 60_000, NOW)).toBe(false);
    expect(serversDue(NOW - SERVERS_RENEW_MS, NOW)).toBe(true);
  });
});

describe("when the caller hangs up", () => {
  it("tries again to close a call that did not get through, but not one the server refused", () => {
    expect(closeAgain(new Error("Network request failed"), 2)).toBe(true);
    expect(closeAgain({ status: 503 }, 1)).toBe(true);
    expect(closeAgain({ status: 404 }, 2)).toBe(false);
    expect(closeAgain(new Error("Network request failed"), 0)).toBe(false);
  });

  it("stops ringing for a call that was never closed", () => {
    expect(rungOut(0, 45_000)).toBe(false);
    expect(rungOut(0, 61_000)).toBe(true);
  });
});
