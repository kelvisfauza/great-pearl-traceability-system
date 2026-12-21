import { describe, expect, it } from "bun:test";

import { forMe, offers, readGroupCandidate, readGroupSdp, sender } from "./group-signal";

describe("group call steps", () => {
  it("lets exactly one of two devices make the offer", () => {
    expect(offers("a", "b")).toBe(true);
    expect(offers("b", "a")).toBe(false);
  });

  it("reads the website's offer and candidate shapes", () => {
    expect(readGroupSdp({ from: "a", to: "b", sdp: { type: "offer", sdp: "v=0" } }, "answer")).toEqual({ type: "offer", sdp: "v=0" });
    expect(readGroupSdp({ sdp: null }, "offer")).toBeNull();
    expect(readGroupCandidate({ candidate: { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0, usernameFragment: "x" } })).toEqual({ candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 });
    expect(readGroupCandidate({ candidate: { candidate: "" } })).toBeNull();
  });

  it("ignores steps meant for someone else", () => {
    expect(forMe({ to: "me" }, "me")).toBe(true);
    expect(forMe({ to: "you" }, "me")).toBe(false);
    expect(forMe({ from: "x" }, "me")).toBe(true);
    expect(sender({ from: "x" })).toBe("x");
    expect(sender({})).toBeNull();
  });
});
