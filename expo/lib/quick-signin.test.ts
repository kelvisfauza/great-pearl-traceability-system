import { describe, expect, it } from "bun:test";

import { approvalAsksFingerprint, offerQuickSignIn, quickSignInReady } from "./quick-signin-rules";

const base = { deviceApproved: true, phoneCanConfirm: true, owner: null, email: "Ben@example.com", skippedBy: null };

describe("fingerprint sign-in", () => {
  it("is offered after a password sign-in on an approved phone", () => {
    expect(offerQuickSignIn(base)).toBe(true);
  });
  it("is not offered on a phone still waiting for approval", () => {
    expect(offerQuickSignIn({ ...base, deviceApproved: false })).toBe(false);
  });
  it("is not offered where the phone has no fingerprint or face set up", () => {
    expect(offerQuickSignIn({ ...base, phoneCanConfirm: false })).toBe(false);
  });
  it("is not offered again to someone who skipped it or already has it", () => {
    expect(offerQuickSignIn({ ...base, skippedBy: "ben@example.com" })).toBe(false);
    expect(offerQuickSignIn({ ...base, owner: "ben@example.com" })).toBe(false);
  });
  it("is offered to a different person on the same phone", () => {
    expect(offerQuickSignIn({ ...base, owner: "alex@example.com", skippedBy: "alex@example.com" })).toBe(true);
  });
  it("shows the button only when it is on and the phone can confirm", () => {
    expect(quickSignInReady("ben@example.com", true)).toBe(true);
    expect(quickSignInReady(null, true)).toBe(false);
    expect(quickSignInReady("ben@example.com", false)).toBe(false);
  });
  it("asks for the fingerprint on an approval only for the person it belongs to", () => {
    expect(approvalAsksFingerprint("ben@example.com", "BEN@example.com", true)).toBe(true);
    expect(approvalAsksFingerprint("alex@example.com", "ben@example.com", true)).toBe(false);
    expect(approvalAsksFingerprint(null, "ben@example.com", true)).toBe(false);
  });
});
