import { describe, expect, it } from "vitest";

import { passwordProblem } from "./password-rules";

describe("changing a password on the phone", () => {
  it("needs the current password, six characters, a matching repeat and a different password", () => {
    expect(passwordProblem("", "abcdef", "abcdef")).toBe("Enter your current password.");
    expect(passwordProblem("old-one", "abc", "abc")).toBe("Your new password needs at least 6 characters.");
    expect(passwordProblem("old-one", "abcdef", "abcdeg")).toBe("The two new passwords do not match.");
    expect(passwordProblem("abcdef", "abcdef", "abcdef")).toBe("Choose a password different from your current one.");
    expect(passwordProblem("old-one", "abcdef", "abcdef")).toBeNull();
  });
});
