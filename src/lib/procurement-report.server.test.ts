import { describe, expect, it } from "vitest";

import { saveDailyReport } from "./procurement-report.server";

const me = { name: "Practice Buyer" };
const now = new Date("2026-12-19T08:00:00Z");
const entry = { suppliersVisited: 3, kilogramsPurchased: 1240.5, averagePrice: 14800, observations: "Good cherries" };

// A stand-in for the database and the email service: every write and every email request is recorded, so
// nothing real is saved or sent.
function fake(options: { existing?: boolean; email?: { ok: boolean; sent?: number; error?: string } | "down"; editable?: boolean }) {
  const writes: { kind: string; value: Record<string, unknown> }[] = [];
  const emails: unknown[] = [];
  const from = () => {
    let kind = "read";
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "ilike"]) chain[method] = () => chain;
    chain["insert"] = (value: Record<string, unknown>) => ((kind = "insert"), writes.push({ kind, value }), chain);
    chain["update"] = (value: Record<string, unknown>) => ((kind = "update"), writes.push({ kind, value }), chain);
    chain["maybeSingle"] = () => Promise.resolve({ data: options.existing ? { id: "report-1" } : null, error: null });
    chain["single"] = () => Promise.resolve({ data: { id: "report-new" }, error: null });
    chain["then"] = (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: options.editable === false ? [] : [{ id: "report-1" }], error: null }).then(resolve);
    return chain;
  };
  const client = {
    from,
    rpc: () => Promise.resolve({ data: "buyer@example.com", error: null }),
    functions: {
      invoke: (_name: string, request: unknown) => {
        emails.push(request);
        return Promise.resolve(options.email === "down" ? { data: null, error: { message: "down" } } : { data: options.email ?? { ok: true, sent: 4 }, error: null });
      },
    },
  };
  return { client: client as never, writes, emails };
}

describe("filing the daily procurement report from the phone", () => {
  it("files today's report under the caller and emails it", async () => {
    const { client, writes, emails } = fake({});
    expect(await saveDailyReport(client, me, entry, now)).toEqual({ ok: true, emailed: true, message: "Report filed and sent to 4 admin emails for review." });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ kind: "insert", value: { report_date: "2026-12-19", submitted_by_email: "buyer@example.com", submitted_by_name: "Practice Buyer", suppliers_visited: 3, kilograms_purchased: 1240.5, average_price: 14800, observations: "Good cherries", issues: null } });
    expect(emails).toEqual([{ body: { reportId: "report-new" } }]);
  });

  it("updates the report already filed today rather than filing a second one", async () => {
    const { client, writes, emails } = fake({ existing: true });
    expect((await saveDailyReport(client, me, entry, now)).ok).toBe(true);
    expect(writes.map((write) => write.kind)).toEqual(["update"]);
    expect(emails).toEqual([{ body: { reportId: "report-1" } }]);
  });

  it("refuses a report without observations and saves nothing", async () => {
    const { client, writes, emails } = fake({});
    expect(await saveDailyReport(client, me, { ...entry, observations: "  " }, now)).toEqual({ ok: false, emailed: false, message: "Describe what you observed today." });
    expect(writes).toHaveLength(0);
    expect(emails).toHaveLength(0);
  });

  it("keeps the report saved and says so when the email cannot be sent", async () => {
    for (const email of ["down", { ok: false, error: "No admin recipients found" }] as const) {
      const { client, writes } = fake({ email });
      expect(await saveDailyReport(client, me, entry, now)).toEqual({ ok: true, emailed: false, message: "Report saved, but the email could not be sent. Administration can still view it." });
      expect(writes).toHaveLength(1);
    }
  });

  it("sends no email when the saved report could not be changed", async () => {
    const { client, emails } = fake({ existing: true, editable: false });
    expect((await saveDailyReport(client, me, entry, now)).ok).toBe(false);
    expect(emails).toHaveLength(0);
  });
});
