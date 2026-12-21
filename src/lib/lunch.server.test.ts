import { describe, expect, it } from "vitest";

import {
  createLunchList,
  releaseLunchList,
  submitPerDiem,
} from "./lunch.server";

const LIST = "11111111-1111-4111-8111-111111111111";
const BEN = "22222222-2222-4222-8222-222222222222";
const now = new Date("2026-12-21T09:00:00Z");

// A stand-in for the database and the release service: every routine call and release is recorded.
function fake(options: {
  me?: string;
  admin?: boolean;
  status?: string;
  createdBy?: string;
  recent?: boolean;
  release?: () => Promise<{ data: unknown; error: { message: string } | null }>;
  rpcError?: { code: string; message: string };
}) {
  const calls: { name: string; args: unknown }[] = [];
  const releases: unknown[] = [];
  const me = options.me ?? "fin@x.com";
  const rows: Record<string, unknown[]> = {
    lunch_allowance_batches: [
      {
        id: LIST,
        status: options.status ?? "pending_finance",
        created_by_email: options.createdBy ?? "admin@x.com",
        admin_approved_by: options.createdBy ?? "admin@x.com",
        amount_per_person: 3000,
        allowance_date: "2026-12-21",
      },
    ],
    lunch_allowance_items: [
      {
        id: "i1",
        batch_id: LIST,
        employee_id: BEN,
        employee_name: "Ben",
        phone: "256772123456",
        amount: 3000,
        status: "pending",
      },
    ],
  };
  const from = (table: string) => {
    const chain: Record<string, unknown> = {};
    for (const method of ["select", "eq", "in", "or", "order", "limit", "gte"])
      chain[method] = () => chain;
    const answer = () => {
      if (table === "employees")
        return [
          {
            id: BEN,
            name: "Ben",
            phone: "0772123456",
            status: "Active",
            disabled: false,
            email: me,
            department: "Store",
            role: options.admin ? "Administrator" : "User",
          },
        ];
      if (table === "lunch_allowance_batches" && options.recent === false)
        return [];
      return rows[table] ?? [];
    };
    chain["maybeSingle"] = () =>
      Promise.resolve({ data: answer()[0] ?? null, error: null });
    chain["then"] = (resolve: (value: unknown) => unknown) =>
      Promise.resolve({ data: answer(), error: null }).then(resolve);
    return chain;
  };
  const rpc = (name: string, args: unknown) => {
    if (name === "can_approve_finance")
      return Promise.resolve({ data: true, error: null });
    if (name === "is_current_user_admin")
      return Promise.resolve({ data: options.admin === true, error: null });
    calls.push({ name, args });
    return Promise.resolve(
      options.rpcError
        ? { data: null, error: options.rpcError }
        : {
            data: { document_number: "PD-2026-0007", amount: 30_000 },
            error: null,
          },
    );
  };
  const functions = {
    invoke: (_name: string, payload: { body: unknown }) => {
      releases.push(payload.body);
      return (
        options.release ??
        (() =>
          Promise.resolve({
            data: { ok: true, sent: 1, failed: 0 },
            error: null,
          }))
      )();
    },
  };
  return { client: { from, rpc, functions } as never, calls, releases };
}

describe("lunch allowances from the phone", () => {
  it("releases once through the release service and reports who was sent", async () => {
    const { client, releases } = fake({});
    expect(
      await releaseLunchList(client, "u", {
        id: LIST,
        mode: "phone",
        total: 3000,
      }),
    ).toEqual({ ok: true, message: "Lunch money sent to 1 person." });
    expect(releases).toEqual([{ batch_id: LIST, payment_mode: "phone" }]);
  });

  it("does not release a list the person made, one already released, or one whose total changed", async () => {
    for (const options of [
      { createdBy: "fin@x.com" },
      { status: "completed" },
    ]) {
      const { client, releases } = fake(options);
      expect(
        (
          await releaseLunchList(client, "u", {
            id: LIST,
            mode: "phone",
            total: 3000,
          })
        ).ok,
      ).toBe(false);
      expect(releases).toHaveLength(0);
    }
    const { client, releases } = fake({});
    expect(
      (
        await releaseLunchList(client, "u", {
          id: LIST,
          mode: "wallet",
          total: 6000,
        })
      ).message,
    ).toMatch(/changed since you opened it/);
    expect(releases).toHaveLength(0);
  });

  it("reports a release with no answer as unknown, never as failed", async () => {
    const { client } = fake({
      release: () => Promise.reject(new Error("timeout")),
    });
    expect(
      (
        await releaseLunchList(client, "u", {
          id: LIST,
          mode: "phone",
          total: 3000,
        })
      ).message,
    ).toMatch(/could not tell.*do not release it again/);
  });

  it("lets only an Admin make a list, saves it once and refuses a changed total", async () => {
    const entry = {
      date: "2026-12-21",
      amount: 3000,
      total: 3000,
      people: [{ employeeId: BEN, phone: "" }],
    };
    const staff = fake({ me: "admin@x.com", recent: false });
    expect((await createLunchList(staff.client, "u", entry, now)).message).toBe(
      "Only an Admin can make a lunch list.",
    );
    expect(staff.calls).toHaveLength(0);

    const admin = fake({ me: "admin@x.com", admin: true, recent: false });
    expect(
      (await createLunchList(admin.client, "u", { ...entry, total: 9000 }, now))
        .ok,
    ).toBe(false);
    expect(admin.calls).toHaveLength(0);
    expect(await createLunchList(admin.client, "u", entry, now)).toEqual({
      ok: true,
      message:
        "Lunch list for 1 person (UGX 3,000) approved and waiting for Finance.",
    });
    expect(admin.calls).toEqual([
      {
        name: "create_lunch_allowance_batch",
        args: {
          p_date: "2026-12-21",
          p_amount: 3000,
          p_notes: "",
          p_items: [{ employee_id: BEN, phone: "0772123456" }],
        },
      },
    ]);

    const twice = fake({ me: "admin@x.com", admin: true });
    expect(
      (await createLunchList(twice.client, "u", entry, now)).message,
    ).toMatch(/already saved/);
    expect(twice.calls).toHaveLength(0);
  });
});

describe("per diem from the phone", () => {
  it("hands in the printed form by its number and says a refusal plainly", async () => {
    const sent = fake({});
    expect(await submitPerDiem(sent.client, "u", " pd-2026-0007 ")).toEqual({
      ok: true,
      message:
        "Per diem form PD-2026-0007 (UGX 30,000) was sent and is waiting for Admin approval.",
    });
    expect(sent.calls).toEqual([
      { name: "submit_per_diem_form", args: { p_number: "PD-2026-0007" } },
    ]);
    const refused = fake({
      rpcError: {
        code: "P0001",
        message: "This form number has already been submitted",
      },
    });
    expect(await submitPerDiem(refused.client, "u", "PD-1")).toEqual({
      ok: false,
      message: "This form number has already been submitted. Nothing was sent.",
    });
  });
});
