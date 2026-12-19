import { describe, expect, it } from "vitest";

import { sendSupplierReminder } from "./procurement-reminder.server";

const ID = "33333333-3333-4333-8333-333333333331";

// A stand-in for the database and the text service: every text request is recorded and nothing is sent.
function fake(supplier: { name: string; phone: string | null } | null, answer: unknown = { success: true }) {
  const texts: unknown[] = [];
  const chain: Record<string, unknown> = {};
  for (const method of ["select", "eq"]) chain[method] = () => chain;
  chain["maybeSingle"] = () => Promise.resolve({ data: supplier && { id: ID, ...supplier }, error: null });
  const client = {
    from: () => chain,
    functions: { invoke: (name: string, request: unknown) => (texts.push({ name, request }), Promise.resolve({ data: answer, error: null })) },
  };
  return { client: client as never, texts };
}

describe("sending a supplier reminder from the phone", () => {
  it("texts the number saved on the supplier's profile as a procurement reminder", async () => {
    const { client, texts } = fake({ name: "Bukonzo Growers", phone: " 0772000111 " });
    expect(await sendSupplierReminder(client, { supplierId: ID, message: " Please deliver. " })).toEqual({ ok: true, message: "Reminder sent to Bukonzo Growers." });
    expect(texts).toEqual([
      { name: "send-sms", request: { body: { phone: "0772000111", message: "Please deliver.", userName: "Bukonzo Growers", messageType: "procurement_reminder" } } },
    ]);
  });

  it("sends nothing for an empty message or a supplier without a phone number", async () => {
    const empty = fake({ name: "A", phone: "0772000111" });
    expect((await sendSupplierReminder(empty.client, { supplierId: ID, message: "  " })).ok).toBe(false);
    const noPhone = fake({ name: "Kasese Hill Farmers", phone: null });
    expect(await sendSupplierReminder(noPhone.client, { supplierId: ID, message: "Hello" })).toEqual({ ok: false, message: "Kasese Hill Farmers has no phone number on file." });
    expect([...empty.texts, ...noPhone.texts]).toHaveLength(0);
  });

  it("reports a repeat the text service blocked as not sent", async () => {
    const { client } = fake({ name: "A", phone: "0772000111" }, { success: true, deduplicated: true, reason: "Same message already sent within 20 hours." });
    expect(await sendSupplierReminder(client, { supplierId: ID, message: "Hello" })).toEqual({ ok: false, message: "Not sent: Same message already sent within 20 hours." });
  });

  it("refuses an unknown supplier", async () => {
    const { client, texts } = fake(null);
    await expect(sendSupplierReminder(client, { supplierId: ID, message: "Hello" })).rejects.toMatchObject({ status: 404 });
    expect(texts).toHaveLength(0);
  });
});
