import { beforeEach, describe, expect, it } from "bun:test";

import {
  VAULT_IDLE_MS,
  closeVault,
  isLockedOut,
  markVaultOpen,
  pinDigits,
  pinEntryProblem,
  touchVault,
  vaultIsOpen,
} from "./vault-lock";

const start = 1_800_000_000_000;

describe("the vault's automatic close", () => {
  beforeEach(() => closeVault());

  it("stays open for five minutes after the last touch, then closes", () => {
    markVaultOpen("a@example.com", start);
    expect(vaultIsOpen("a@example.com", start + VAULT_IDLE_MS - 1)).toBe(true);
    expect(vaultIsOpen("a@example.com", start + VAULT_IDLE_MS)).toBe(false);
  });

  it("is pushed out by a touch while open, and never reopened by one", () => {
    markVaultOpen("a@example.com", start);
    touchVault("a@example.com", start + 4 * 60 * 1000);
    expect(vaultIsOpen("a@example.com", start + 8 * 60 * 1000)).toBe(true);
    touchVault("a@example.com", start + 20 * 60 * 1000);
    expect(vaultIsOpen("a@example.com", start + 20 * 60 * 1000)).toBe(false);
  });

  it("is closed for another person on the same phone, and after closing", () => {
    markVaultOpen("a@example.com", start);
    expect(vaultIsOpen("b@example.com", start + 1000)).toBe(false);
    touchVault("b@example.com", start + 1000);
    expect(vaultIsOpen("b@example.com", start + 2000)).toBe(false);
    closeVault();
    expect(vaultIsOpen("a@example.com", start + 1000)).toBe(false);
  });
});

describe("typing a vault PIN", () => {
  it("keeps six digits however it was typed", () => {
    expect(pinDigits("48 29-15")).toBe("482915");
    expect(pinDigits("4829157")).toBe("482915");
    expect(pinDigits("abc")).toBe("");
  });

  it("needs both boxes full and the same", () => {
    expect(pinEntryProblem("48291", "482915")).toBe("Enter all 6 digits in both boxes.");
    expect(pinEntryProblem("482915", "482916")).toBe("The two PINs do not match.");
    expect(pinEntryProblem("482915", "482915")).toBeNull();
  });

  it("knows when the wrong-try lock is still running", () => {
    expect(isLockedOut(new Date(start + 60_000).toISOString(), start)).toBe(true);
    expect(isLockedOut(new Date(start - 1).toISOString(), start)).toBe(false);
    expect(isLockedOut(null, start)).toBe(false);
  });
});
