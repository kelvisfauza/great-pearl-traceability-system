import { describe, expect, it } from "vitest";

import { isPromptRef, pickPromptRef, promptState, promptWords } from "./approvalPrompt";

const ID = "11111111-1111-4111-8111-111111111111";

describe("approvals finish on the phone", () => {
  it("sends a request the phone can approve to the phone", () => {
    const ref = pickPromptRef([`request:${ID}`, `payout:${ID}`], [{ ref: `payout:${ID}`, canApprove: true }]);
    expect(ref).toBe(`payout:${ID}`);
    expect(promptState(ref, 1)).toBe("sent");
  });
  it("still keeps it off the website when no phone can be alerted", () => {
    expect(promptState(`request:${ID}`, 0)).toBe("open_app");
    expect(promptWords("open_app")).toMatch(/Sign in on your phone/);
  });
  it("leaves the website to decide only what the phone cannot", () => {
    expect(pickPromptRef([`request:${ID}`], [])).toBeNull();
    expect(pickPromptRef([`request:${ID}`], [{ ref: `request:${ID}`, canApprove: false }])).toBeNull();
    expect(promptState(null, 3)).toBe("website");
  });
  it("accepts only request handles", () => {
    expect(isPromptRef(`loan:${ID}`)).toBe(true);
    expect(isPromptRef(`wallet:${ID}`)).toBe(false);
    expect(isPromptRef("request:1")).toBe(false);
  });
});
