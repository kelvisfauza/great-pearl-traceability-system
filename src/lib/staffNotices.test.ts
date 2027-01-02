import { describe, expect, it } from "vitest";

import { STANDARD_NOTICES, fillNotice, noticeBlanks, noticeProblem, readSavedNotices } from "./staffNotices";

describe("staff notices", () => {
  it("finds each blank once and fills the answered ones", () => {
    const text = "Closed on [date] for [reason]. Back on [date].";
    expect(noticeBlanks(text)).toEqual(["date", "reason"]);
    expect(fillNotice(text, { date: "5 Jan", reason: " " })).toBe("Closed on 5 Jan for [reason]. Back on 5 Jan.");
  });

  it("cannot be sent while a blank is still open", () => {
    const airtime = STANDARD_NOTICES.find((notice) => notice.id === "airtime")!;
    expect(noticeProblem(airtime.message)).toBe("Fill in: month.");
    expect(noticeProblem(fillNotice(airtime.message, { month: "January 2027" }))).toBeNull();
    expect(noticeProblem("Hi")).toBe("Write the notice first.");
    expect(noticeProblem("x".repeat(901))).toContain("under 900");
  });

  it("names no payment or text company in a standard notice", () => {
    for (const notice of STANDARD_NOTICES) expect(notice.message).not.toMatch(/gosente|yo payments|yoola|bulksms/i);
  });

  it("reads saved notices safely", () => {
    expect(readSavedNotices({ items: [{ label: " Stock take ", message: "Dear {name}, stock take on [date]." }, { label: "", message: "x" }, 5] })).toEqual([
      { id: "saved:Stock take", label: "Stock take", message: "Dear {name}, stock take on [date].", saved: true },
    ]);
    expect(readSavedNotices(null)).toEqual([]);
  });
});
