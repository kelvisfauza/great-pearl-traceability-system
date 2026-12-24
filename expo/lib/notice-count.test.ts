import { describe, expect, it } from "vitest";

import { newNotice } from "./notice-count";

describe("announcing a system notification while the app is open", () => {
  const list = [
    { id: "n3", read: false },
    { id: "n2", read: true },
    { id: "n1", read: false },
  ];

  it("says nothing on the first look", () => {
    expect(newNotice(null, list)).toBeNull();
  });

  it("announces the newest unread one that was not there before, once", () => {
    expect(newNotice(["n2", "n1"], list)).toEqual({ id: "n3", read: false });
    expect(newNotice(["n3", "n2", "n1"], list)).toBeNull();
  });

  it("never announces one already read elsewhere", () => {
    expect(newNotice(["n1"], [{ id: "n2", read: true }, { id: "n1", read: false }])).toBeNull();
  });
});
