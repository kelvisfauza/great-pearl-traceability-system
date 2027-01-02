import { describe, expect, it } from "vitest";

import { addSent, applyOutcome, failureOutcome, filterNamed, keptReport, keptSignature, mergeNamed, offlineOpenAllowed, outboxLine, upsert, type OutboxItem, type SentItem } from "./rules";

const sale = (id: string, state: OutboxItem["state"] = "waiting"): OutboxItem => ({
  id,
  kind: "sale",
  state,
  title: "Sale",
  detail: "",
  createdAt: "2027-01-02T10:00:00.000Z",
  message: null,
  entry: { date: "2027-01-02", customerId: "c", customerName: "Buyer", coffeeType: "Arabica", kg: 10, unitPrice: 100, total: 1000, truck: "UAX", driver: "Ali" },
});

describe("kept entries", () => {
  it("keeps an entry when nothing answered, so it is sent later", () => {
    const outcome = failureOutcome(null, "sales");
    expect(outcome.kind).toBe("later");
    expect(applyOutcome([sale("a")], "a", outcome)).toHaveLength(1);
  });

  it("keeps an entry when the system is in trouble", () => {
    expect(failureOutcome(500, "sales").kind).toBe("later");
    expect(failureOutcome(429, "sales").kind).toBe("later");
  });

  it("never sends on after a lost sign-in", () => {
    expect(failureOutcome(401, "sales").kind).toBe("signedOut");
  });

  it("removes an entry only once it was sent", () => {
    expect(applyOutcome([sale("a"), sale("b")], "a", { kind: "sent", message: "Saved" }).map((item) => item.id)).toEqual(["b"]);
  });

  it("holds a refused entry for the person, with the reason", () => {
    const [item] = applyOutcome([sale("a")], "a", { kind: "refused", message: "Only 5 kg is in stock." });
    expect(item?.state).toBe("attention");
    expect(item?.message).toBe("Only 5 kg is in stock.");
  });

  it("replaces an entry saved again under the same sending number", () => {
    expect(upsert([sale("a", "attention")], sale("a"))).toEqual([sale("a")]);
    expect(upsert([sale("a")], sale("b"))).toHaveLength(2);
  });

  it("says how many wait and how many need the person", () => {
    expect(outboxLine([])).toBe("");
    expect(outboxLine([sale("a"), sale("b"), sale("c", "attention")])).toBe("2 entries waiting to be sent, 1 needs you");
  });
});

describe("opening without a connection", () => {
  const now = new Date("2027-01-05T10:00:00.000Z").getTime();
  it("opens within 72 hours of the last checked sign-in", () => {
    expect(offlineOpenAllowed({ userId: "u", at: "2027-01-03T10:00:00.000Z" }, "u", now)).toBe(true);
    expect(offlineOpenAllowed({ userId: "u", at: "2027-01-03T10:00:00.000Z" }, null, now)).toBe(true);
  });
  it("stays shut after 72 hours, for another person, or with nothing saved", () => {
    expect(offlineOpenAllowed({ userId: "u", at: "2027-01-02T09:59:00.000Z" }, "u", now)).toBe(false);
    expect(offlineOpenAllowed({ userId: "u", at: "2027-01-05T09:00:00.000Z" }, "other", now)).toBe(false);
    expect(offlineOpenAllowed(null, "u", now)).toBe(false);
  });
});

describe("saved suppliers", () => {
  const a = { id: "1", name: "Kasese Farmers" };
  const b = { id: "2", name: "Bwera Growers" };
  it("keeps each supplier once, newest answer first", () => {
    expect(mergeNamed([a, b], [b]).map((row) => row.id)).toEqual(["2", "1"]);
  });
  it("finds a saved supplier by part of the name", () => {
    expect(filterNamed([a, b], "bwe")).toEqual([b]);
    expect(filterNamed([a, b], "")).toHaveLength(2);
  });
});

describe("what the phone shows and reports about kept entries", () => {
  const sent = (id: string): SentItem => ({ id, kind: "sale", title: "Sale", detail: "", createdAt: "2027-01-02T10:00:00.000Z", sentAt: "2027-01-02T12:00:00.000Z", message: "Saved." });

  it("lists a sent entry once, newest first, and drops the oldest past the cap", () => {
    const list = addSent(addSent(addSent([], sent("a")), sent("b")), sent("a"));
    expect(list.map((item) => item.id)).toEqual(["a", "b"]);
    expect(addSent([sent("a"), sent("b")], sent("c"), 2).map((item) => item.id)).toEqual(["c", "a"]);
  });

  it("reports waiting entries apart from those that need the person", () => {
    const report = keptReport([sale("a"), sale("b", "attention"), sale("c", "finish")]);
    expect(report.waiting).toBe(1);
    expect(report.needsPerson).toBe(2);
    expect(report.entries.map((line) => line.state)).toEqual(["waiting", "needsPerson", "needsPerson"]);
    expect(report.entries[0]?.kind).toBe("Sale");
  });

  it("reports again only when what is held changes", () => {
    expect(keptSignature([sale("a"), sale("b")])).toBe(keptSignature([sale("b"), sale("a")]));
    expect(keptSignature([sale("a")])).not.toBe(keptSignature([sale("a", "attention")]));
    expect(keptSignature([])).toBe("");
  });
});
