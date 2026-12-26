import { describe, expect, it } from "vitest";

import { blocksAccount, cleanDetails, detailsProblem, employeeChanges } from "./onboarding";
import { lessonsFor, trainingDone } from "./trainingLessons";

const good = { fullName: "Practice Person", dateOfBirth: "1995-04-23", gender: "Female", nationalId: "CF95000000XYZ", phone: "0772000111", address: "Kasese", nextOfKinName: "Kin Person", nextOfKinPhone: "0701000222", educationLevel: "Diploma", mobileMoneyNumber: "0772000111", mobileMoneyName: "Practice Person" };

describe("new staff details at first sign-in", () => {
  it("asks for personal, contact, education and mobile money answers", () => {
    expect(detailsProblem(good, "2026-12-26")).toBeNull();
    for (const key of ["fullName", "dateOfBirth", "nationalId", "phone", "address", "nextOfKinName", "educationLevel", "mobileMoneyNumber", "mobileMoneyName"]) {
      expect(detailsProblem({ ...good, [key]: "" }, "2026-12-26")).toMatch(/^Fill in/);
    }
  });

  it("takes bank details whole or not at all", () => {
    expect(detailsProblem({ ...good, bankName: "Stanbic" }, "2026-12-26")).toMatch(/Bank details/);
    expect(detailsProblem({ ...good, bankName: "Stanbic", accountName: "Practice Person", accountNumber: "9030001234" }, "2026-12-26")).toBeNull();
  });

  it("refuses a wrong phone number and drops answers it did not ask for", () => {
    expect(detailsProblem({ ...good, phone: "772000111" }, "2026-12-26")).toMatch(/10 digits/);
    expect(cleanDetails({ phone: " 0772 000-111 ", role: "Super Admin", salary: "9000000" })).toEqual({ phone: "0772000111" });
  });

  it("writes only personal, contact and bank answers onto the staff record", () => {
    const changes = employeeChanges({ ...good, bankName: "Stanbic", accountName: "Practice Person", accountNumber: "9030001234" });
    expect(changes).toMatchObject({ profile_completed: true, phone: "0772000111", national_id_number: "CF95000000XYZ", bank_name: "Stanbic", emergency_contact: "Kin Person 0701000222" });
    for (const column of ["role", "permissions", "salary", "status", "email"]) expect(changes).not.toHaveProperty(column);
  });

  it("holds the account until an administrator approves", () => {
    expect(["required", "submitted", "sent_back"].map((s) => blocksAccount(s as "required"))).toEqual([true, true, true]);
    expect(blocksAccount("approved")).toBe(false);
    expect(blocksAccount("none")).toBe(false);
  });

  it("gives lessons only for the tools the account may open", () => {
    const store = lessonsFor({ permissions: ["Store Management"], isAdmin: false }).map((l) => l.id);
    expect(store).toContain("store");
    expect(store).toContain("vault");
    expect(store).not.toContain("finance");
    expect(store).not.toContain("approvals");
    expect(trainingDone(lessonsFor({ permissions: [], isAdmin: false }), ["home", "vault", "messages", "leave"])).toBe(false);
    expect(trainingDone(lessonsFor({ permissions: [], isAdmin: false }), ["home", "vault", "messages", "leave", "account"])).toBe(true);
  });
});
