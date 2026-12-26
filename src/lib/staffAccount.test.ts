import { describe, expect, it } from "vitest";

import { applicantHasAccount } from "./staffAccount";

const staff = [
  { email: "onesmusrubambura@greatpearlcoffee.com", phone: "0778479944" },
  { email: "Athwanzired@gmail.com", phone: null },
];

describe("applicantHasAccount", () => {
  it("counts an applicant already taken on as having an account", () => {
    expect(applicantHasAccount({ status: "Onboarded", email: "orubambura@gmail.com", phone: "0700000000" }, staff)).toBe(true);
  });
  it("matches a staff record by email, whatever the letter case", () => {
    expect(applicantHasAccount({ status: "Submit Documents", email: " athwanzired@gmail.com", phone: "0790282181" }, staff)).toBe(true);
  });
  it("matches a staff record by phone written another way", () => {
    expect(applicantHasAccount({ status: "Reviewed", email: "other@gmail.com", phone: "+256 778 479944" }, staff)).toBe(true);
  });
  it("leaves a new applicant free to get a sign-in", () => {
    expect(applicantHasAccount({ status: "Accepted", email: "info.rhiganmuhindo@gmail.com", phone: "0701234567" }, staff)).toBe(false);
    expect(applicantHasAccount({ status: "Accepted", email: null, phone: "" }, staff)).toBe(false);
  });
});
