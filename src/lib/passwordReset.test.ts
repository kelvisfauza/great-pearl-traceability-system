import { describe, expect, it } from "vitest";

import { decideProblem, newPasswordProblem, resetLapsed } from "./passwordReset";

const now = new Date("2026-12-26T12:00:00Z");
const waiting = { status: "pending", authUserId: "person", requestedAt: "2026-12-26T10:00:00Z" };

describe("password reset with administrator approval", () => {
  it("needs a password of at least six characters, typed twice", () => {
    expect(newPasswordProblem("abc12", "abc12")).toMatch(/at least 6/);
    expect(newPasswordProblem("abc123", "abc124")).toMatch(/do not match/);
    expect(newPasswordProblem("abc123", "abc123")).toBeNull();
  });

  it("lets only an administrator approve, and never their own reset", () => {
    expect(decideProblem(waiting, { userId: "admin", isAdmin: false }, now)).toMatch(/Only an administrator/);
    expect(decideProblem(waiting, { userId: "person", isAdmin: true }, now)).toMatch(/your own/);
    expect(decideProblem(waiting, { userId: "admin", isAdmin: true }, now)).toBeNull();
  });

  it("does not decide a reset twice or after three days", () => {
    expect(decideProblem({ ...waiting, status: "approved" }, { userId: "admin", isAdmin: true }, now)).toMatch(/already been decided/);
    expect(resetLapsed("2026-12-23T11:59:00Z", now)).toBe(true);
    expect(decideProblem({ ...waiting, requestedAt: "2026-12-23T11:59:00Z" }, { userId: "admin", isAdmin: true }, now)).toMatch(/too old/);
  });
});
