import { describe, expect, it } from "vitest";

import { receiveSample } from "./lab-samples.server";

const ID = "66666666-6666-4666-8666-666666666666";
const me = { name: "Practice Lab", email: "lab@example.com" };

// A stand-in for the database: the guarded save finds the order only while it is pending, and every write is
// recorded, so nothing real is touched.
function fakeDatabase(order: { status: string; received_by?: string; received_grams?: number }) {
  const writes: { value: unknown; filters: string[] }[] = [];
  const from = () => {
    let write: (typeof writes)[number] | null = null;
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq"])
      chain[method] = (...args: unknown[]) => {
        if (write && method === "eq") write.filters.push(`${String(args[0])}=${String(args[1])}`);
        return chain;
      };
    chain["update"] = (value: unknown) => {
      write = { value, filters: [] };
      writes.push(write);
      return chain;
    };
    chain["maybeSingle"] = () => Promise.resolve({ data: { order_number: "SO-20261219-0003", ...order }, error: null });
    chain["then"] = (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: order.status === "pending" ? [{ order_number: "SO-20261219-0003" }] : [], error: null }).then(resolve);
    return chain;
  };
  return { client: { from } as never, writes };
}

describe("receiving a sample from the phone", () => {
  it("saves the grams, moisture and receiver, only while the order is pending", async () => {
    const { client, writes } = fakeDatabase({ status: "pending" });
    const result = await receiveSample(client, me, { orderId: ID, grams: 500, moisture: 12.5, observation: " Clean bag " });
    expect(result).toEqual({ ok: true, message: "Sample SO-20261219-0003 received in the lab by Practice Lab." });
    expect(writes).toHaveLength(1);
    expect(writes[0]?.value).toMatchObject({ status: "received", received_grams: 500, moisture_percent: 12.5, received_by: "Practice Lab", received_observation: "Clean bag" });
    expect(writes[0]?.filters).toEqual([`id=${ID}`, "status=pending"]);
  });

  it("refuses a sample someone else already received", async () => {
    const { client } = fakeDatabase({ status: "received", received_by: "Another Person", received_grams: 480 });
    expect(await receiveSample(client, me, { orderId: ID, grams: 500, moisture: 12.5 })).toEqual({
      ok: false,
      message: "SO-20261219-0003 has already been received by Another Person.",
    });
  });

  it("answers the same receipt sent twice as already saved", async () => {
    const { client } = fakeDatabase({ status: "received", received_by: "Practice Lab", received_grams: 500 });
    expect(await receiveSample(client, me, { orderId: ID, grams: 500, moisture: 12.5 })).toEqual({
      ok: true,
      message: "SO-20261219-0003 was already received in the lab.",
    });
  });
});
