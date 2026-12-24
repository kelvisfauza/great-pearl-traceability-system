import { describe, expect, it } from "vitest";

import { tokenIsViewOnly, viewOnlyRefused } from "./viewOnly";

const token = (claims: object) => `Bearer h.${btoa(JSON.stringify(claims)).replace(/=+$/, "")}.s`;
const reviewer = token({ sub: "1", app_metadata: { provider: "email", view_only: true } });
const staff = token({ sub: "2", app_metadata: { provider: "email" } });

describe("view-only sign-in", () => {
  it("is recognised only by its mark", () => {
    expect(tokenIsViewOnly(reviewer)).toBe(true);
    expect(tokenIsViewOnly(staff)).toBe(false);
    expect(tokenIsViewOnly(token({ app_metadata: { view_only: "true" } }))).toBe(false);
    expect(tokenIsViewOnly(null)).toBe(false);
    expect(tokenIsViewOnly("Bearer not-a-token")).toBe(false);
  });

  it("may open Dashboard, Inventory, Quality and Store", () => {
    for (const path of ["dashboard", "inventory-stock", "inventory-batch", "quality-desk", "store-deliveries"]) {
      expect(viewOnlyRefused("GET", `/api/public/${path}`, reviewer)).toBe(false);
    }
    expect(viewOnlyRefused("POST", "/api/public/staff-session", reviewer)).toBe(false);
  });

  it("is refused the wallet, approvals and every save", () => {
    expect(viewOnlyRefused("GET", "/api/public/wallet", reviewer)).toBe(true);
    expect(viewOnlyRefused("POST", "/api/public/wallet", reviewer)).toBe(true);
    expect(viewOnlyRefused("GET", "/api/public/approvals", reviewer)).toBe(true);
    expect(viewOnlyRefused("POST", "/api/public/store-deliveries", reviewer)).toBe(true);
    expect(viewOnlyRefused("POST", "/api/public/quality-assessment", reviewer)).toBe(true);
    expect(viewOnlyRefused("GET", "/api/public/chat-people", reviewer)).toBe(true);
    expect(viewOnlyRefused("POST", "/_serverFn/anything", reviewer)).toBe(true);
  });

  it("leaves ordinary staff alone", () => {
    expect(viewOnlyRefused("POST", "/api/public/wallet", staff)).toBe(false);
    expect(viewOnlyRefused("POST", "/api/public/store-deliveries", staff)).toBe(false);
    expect(viewOnlyRefused("GET", "/", null)).toBe(false);
  });
});
