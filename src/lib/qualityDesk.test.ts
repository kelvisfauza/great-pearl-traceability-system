import { describe, expect, it } from "vitest";

import { OVERDUE_DAYS } from "@/utils/overdueAssessments";

import {
  QUALITY_OVERDUE_DAYS,
  assessmentPrice,
  assessmentStatusLabel,
  daysWaiting,
  isOverdueWait,
  waitingForQuality,
} from "./qualityDesk";

const record = (id: string, batch: string | null, status: string, created = "2026-12-18T08:00:00Z") => ({
  id,
  batch_number: batch,
  status,
  created_at: created,
});

describe("waiting time", () => {
  it("counts whole days from the delivery day", () => {
    expect(daysWaiting("2026-12-19", "2026-12-19")).toBe(0);
    expect(daysWaiting("2026-12-15", "2026-12-19")).toBe(4);
    expect(daysWaiting("2026-12-20", "2026-12-19")).toBe(0);
    expect(daysWaiting(null, "2026-12-19")).toBe(0);
  });

  it("is overdue only after more than 3 days, as on the website", () => {
    expect(QUALITY_OVERDUE_DAYS).toBe(OVERDUE_DAYS);
    expect(isOverdueWait(3)).toBe(false);
    expect(isOverdueWait(4)).toBe(true);
  });
});

describe("waitingForQuality", () => {
  it("keeps only pending and quality-review deliveries with no saved assessment", () => {
    const waiting = waitingForQuality(
      [
        record("a", "B1", "pending"),
        record("b", "B2", "quality_review"),
        record("c", "B3", "assessed"),
        record("d", "B4", "pending"),
        record("e", "B5", "pending"),
        record("f", null, "pending"),
      ],
      [
        { store_record_id: "d", batch_number: "OTHER" },
        { store_record_id: null, batch_number: "B5" },
      ],
    );
    expect(waiting.map((row) => row.id).sort()).toEqual(["a", "b"]);
  });

  it("shows one row per batch, the newest, newest first", () => {
    const waiting = waitingForQuality(
      [
        record("old", "B1", "pending", "2026-12-10T08:00:00Z"),
        record("new", "B1", "pending", "2026-12-12T08:00:00Z"),
        record("latest", "B2", "pending", "2026-12-18T08:00:00Z"),
      ],
      [],
    );
    expect(waiting.map((row) => row.id)).toEqual(["latest", "new"]);
  });
});

describe("assessments", () => {
  it("names each saved status and leaves an unknown one as saved", () => {
    expect(assessmentStatusLabel("submitted_to_finance")).toBe("Sent to Finance");
    expect(assessmentStatusLabel("approved")).toBe("Approved");
    expect(assessmentStatusLabel("on_hold")).toBe("on_hold");
    expect(assessmentStatusLabel(null)).toBe("Not set");
  });

  it("shows the final price ahead of the suggested one, and a discretion price ahead of both", () => {
    const base = { final_price: 15500, suggested_price: 15000, admin_discretion_buy: false, admin_discretion_price: 0 };
    expect(assessmentPrice(base)).toBe(15500);
    expect(assessmentPrice({ ...base, final_price: null })).toBe(15000);
    expect(assessmentPrice({ ...base, admin_discretion_buy: true, admin_discretion_price: 9000 })).toBe(9000);
    expect(assessmentPrice({ ...base, admin_discretion_buy: false, admin_discretion_price: 9000 })).toBe(15500);
    expect(assessmentPrice({ ...base, final_price: 0, suggested_price: 0 })).toBeNull();
  });
});
