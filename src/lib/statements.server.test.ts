import { describe, expect, it } from "vitest";

import { staffStatement, treasuryStaff } from "./treasury.server";
import { vendorAccount, vendorList } from "./vendors.server";

const BEN = "22222222-2222-4222-8222-222222222222";
const VENDOR = "33333333-3333-4333-8333-333333333333";

// A stand-in for the database: tables answer with saved rows, routines with what the test sets.
function fake(options: { admin?: boolean; procurement?: boolean; vendorRefused?: boolean }) {
  const asked: string[] = [];
  const rows: Record<string, unknown[]> = {
    employees: [{ id: BEN, name: "Ben", email: "ben@x.com", auth_user_id: "auth-ben", department: "Store", wallet_account_number: "GAC-001", disabled: false, status: "Active", role: "User" }],
    wallet_statement_entries: [
      { id: "l1", created_at: "2026-12-01T08:00:00Z", entry_type: "DEPOSIT", source_category: "salary", amount: 50000, reference: "SAL-1", metadata: { description: "December salary", approval_token: "hidden" } },
      { id: "l2", created_at: "2026-12-02T08:00:00Z", entry_type: "WITHDRAWAL", source_category: null, amount: -20000, reference: "WD-1", metadata: { channel: "CASH" } },
    ],
  };
  const from = (table: string) => {
    asked.push(table);
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "or", "order", "limit", "range", "ilike"]) chain[method] = () => chain;
    const answer = { data: rows[table] ?? [], error: null };
    chain["maybeSingle"] = async () => ({ data: (rows[table] ?? [])[0] ?? null, error: null });
    chain["single"] = chain["maybeSingle"];
    chain["then"] = (resolve: (value: unknown) => unknown) => Promise.resolve(answer).then(resolve);
    return chain;
  };
  const rpc = async (name: string, args?: Record<string, unknown>) => {
    asked.push(name);
    if (name === "is_current_user_admin") return { data: options.admin === true, error: null };
    if (name === "user_has_permission") return { data: options.procurement === true, error: null };
    if (name === "get_unified_user_id") return { data: "unified-ben", error: null };
    if (name === "get_effective_wallet_balance") return { data: 30000, error: null };
    if (name === "vendor_account_action" || name === "vendor_account_payments") {
      if (options.vendorRefused) return { data: null, error: { message: "Only active Finance, Procurement and administrators can access vendor accounts" } };
      if (name === "vendor_account_payments")
        return { data: { count: 1, payments: [{ id: "p1", created_at: "2026-12-05T08:00:00Z", amount: 9000, [`${"with"}draw_charge`]: 1000, service_description: "Fuel", payment_method: "cash", yo_status: "cash", initiated_by_name: "Fin" }] }, error: null };
      if (args?.["p_action"] === "list") return { data: { vendors: [{ id: VENDOR, vendor_number: "VND-0001", name: "Mama Cook", phone: "256772000000", service_category: "meals_catering" }] }, error: null };
      return {
        data: {
          vendor: { id: VENDOR, vendor_number: "VND-0001", name: "Mama Cook", phone: "256772000000", service_category: "meals_catering" },
          totals: { count: 1 },
          requests: [{ id: "r1", created_at: "2026-12-04T08:00:00Z", request_type: "meal_plan", description: "Lunch for 20", status: "awaiting_finance", requested_amount: 60000, approved_amount: 61600, paid_amount: 0, admin_approved_by_name: "Fauza" }],
        },
        error: null,
      };
    }
    return { data: null, error: null };
  };
  return { client: { from, rpc } as never, asked };
}

describe("staff statements in Treasury", () => {
  it("are refused to anyone who is not an administrator, before any wallet is read", async () => {
    const { client, asked } = fake({ admin: false });
    await expect(staffStatement(client, "u", BEN)).rejects.toMatchObject({ status: 403 });
    await expect(treasuryStaff(client, "u")).rejects.toMatchObject({ status: 403 });
    expect(asked).not.toContain("ledger_entries");
    expect(asked).not.toContain("wallet_statement_entries");
  });

  it("show the saved wallet balance, every movement newest first and its saved details without secrets", async () => {
    const { client } = fake({ admin: true });
    const statement = await staffStatement(client, "u", BEN);
    expect([statement.name, statement.balance, statement.moneyIn, statement.moneyOut, statement.count]).toEqual(["Ben", 30000, 50000, 20000, 2]);
    expect(statement.lines.map((l) => [l.title, l.moneyIn, l.amount, l.balanceAfter])).toEqual([
      ["Cash Withdrawal", false, 20000, 30000],
      ["December salary", true, 50000, 50000],
    ]);
    const labels = statement.lines[1]?.details.map((d) => d.label) ?? [];
    expect(labels).toContain("Description");
    expect(labels).not.toContain("Approval token");
  });
});

describe("vendor accounts in Procurement", () => {
  it("are refused to staff without Procurement access", async () => {
    const { client, asked } = fake({ procurement: false });
    await expect(vendorList(client, "u")).rejects.toMatchObject({ status: 403 });
    expect(asked).not.toContain("vendor_account_action");
  });

  it("report the vendor routine's own refusal as no access", async () => {
    const { client } = fake({ procurement: true, vendorRefused: true });
    await expect(vendorList(client, "u")).rejects.toMatchObject({ status: 403 });
  });

  it("list vendors and total a vendor's requests and outside payments as the website statement does", async () => {
    const { client } = fake({ procurement: true });
    expect((await vendorList(client, "u")).vendors).toMatchObject([{ number: "VND-0001", name: "Mama Cook", category: "Meals catering" }]);
    const account = await vendorAccount(client, "u", VENDOR);
    expect([account.requested, account.approved, account.paid, account.outstanding]).toEqual([60000, 61600, 10000, 61600]);
    expect(account.records.map((r) => [r.request, r.description, r.state])).toEqual([
      [false, "Fuel", "Cash"],
      [true, "Lunch for 20", "Awaiting finance"],
    ]);
    expect(account.records[1]?.details).toContainEqual({ label: "Admin approved by", value: "Fauza" });
  });
});
