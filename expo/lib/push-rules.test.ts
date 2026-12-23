import { describe, expect, it } from "bun:test";

import { saveDue } from "./push-rules";

describe("saving this phone's ringing address", () => {
  it("saves an address the server has not been given", () => {
    expect(saveDue("a", null, 0, 1_000, false)).toBe(true);
    expect(saveDue("b", "a", 900, 1_000, false)).toBe(true);
  });
  it("does not repeat an address already saved", () => {
    expect(saveDue("a", "a", 900, 1_000, false)).toBe(false);
  });
  it("says it again when the app comes back to the front, at most once a minute", () => {
    expect(saveDue("a", "a", 0, 59_999, true)).toBe(false);
    expect(saveDue("a", "a", 0, 60_000, true)).toBe(true);
  });
  it("never saves an empty address", () => {
    expect(saveDue("", null, 0, 1_000, true)).toBe(false);
  });
});
