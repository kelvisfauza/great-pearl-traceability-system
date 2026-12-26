import { describe, expect, it } from "vitest";

import { announcementOutcome, announcementProblem } from "./announcements";
import { pagePath, readAssistantAnswer } from "./assistant";

describe("announcements from the phone", () => {
  it("needs a title, words and someone to receive it", () => {
    expect(announcementProblem({ title: " ", message: "x", everyone: true, departments: [] })).toContain("title");
    expect(announcementProblem({ title: "t", message: "", everyone: true, departments: [] })).toContain("Write");
    expect(announcementProblem({ title: "t", message: "m", everyone: false, departments: [] })).toContain("Choose who");
    expect(announcementProblem({ title: "t", message: "m", everyone: false, departments: ["Nowhere"] })).toContain("from the list");
    expect(announcementProblem({ title: "t", message: "m", everyone: false, departments: ["Finance"] })).toBeNull();
  });
  it("says when the texts did not go", () => {
    expect(announcementOutcome(24, true, "failed")).toContain("could not be sent");
    expect(announcementOutcome(3, false, "none")).toBe("Announcement sent to 3 people.");
  });
});

describe("universal search answers", () => {
  it("keeps only in-app paths", () => {
    expect(pagePath("/suppliers?id=1")).toBe("/suppliers");
    expect(pagePath("https://example.com/x")).toBeNull();
    expect(pagePath("//evil.example")).toBeNull();
  });
  it("reads no answer as no answer, not as nothing found", () => {
    expect(readAssistantAnswer(null)).toBeNull();
    expect(readAssistantAnswer({ error: "Unauthorized" })).toBeNull();
    const read = readAssistantAnswer({ answer: "Found one.", records: [{ id: "1", type: "coffee_record", title: "Batch 12", subtitle: "500 kg", url: "/store?x=1" }], navigations: [{ label: "Store", url: "/store" }, { label: "Store", url: "/store" }] });
    expect(read?.records[0]).toMatchObject({ kind: "Coffee record", path: "/store" });
    expect(read?.links).toHaveLength(1);
  });
});
