import { describe, expect, it } from "vitest";

import { noticeOwners, toNotice } from "./notices";

describe("the phone's notifications list", () => {
  it("shows a saved notification as written, unread until marked", () => {
    expect(toNotice({ id: "n1", title: " Announcement ", message: "Office closes at 3 PM.", type: "announcement", priority: "High", is_read: false, created_at: "2026-12-22T15:32:08.17799+00:00" })).toEqual({
      id: "n1",
      title: "Announcement",
      message: "Office closes at 3 PM.",
      type: "announcement",
      urgent: true,
      read: false,
      createdAt: "2026-12-22T15:32:08.177Z",
    });
  });

  it("never leaves a notification without a title or a kind", () => {
    expect(toNotice({ id: "n2", title: null, message: null, type: null, priority: null, is_read: null, created_at: "2026-12-22T15:32:08Z" })).toMatchObject({ title: "Notification", message: "", type: "system", urgent: false, read: false });
  });

  it("counts notifications saved under the account or the staff record as the same person's", () => {
    expect(noticeOwners("account-1", "staff-1")).toEqual(["account-1", "staff-1"]);
    expect(noticeOwners("account-1", null)).toEqual(["account-1"]);
  });
});
