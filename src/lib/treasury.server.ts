// The phone's Treasury screen. Everything goes through the website's own treasury routines as the signed-in caller:
// get_treasury_accounts_overview decides who may look (administrators and Finance), and treasury_fund_account and
// treasury_move_funds decide who may act (the Super Admin) and whether the accounts allow it.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type {
  TreasuryActionOutput,
  TreasuryDeskOutput,
  TreasuryFundInput,
  TreasuryMoveInput,
  TreasuryMovementsOutput,
  TreasuryStaffOutput,
  TreasuryStatementOutput,
} from "./api-schemas/treasury";
import { requireActiveStaff } from "./staff-home.server";
import { fundableAccounts, fundProblem, moveProblem } from "./treasuryMove";
import {
  savedDetails,
  walletStatement,
  WALLET_TYPES,
  type LedgerEntry,
} from "./walletStatement";

type Client = SupabaseClient<Database>;
type Desk = z.infer<typeof TreasuryDeskOutput>;
type Row = Record<string, unknown>;

const num = (value: unknown) => Number(value) || 0;
const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value : null;
const money = (amount: number) =>
  `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const iso = (value: unknown) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? new Date(value).toISOString()
    : null;

export async function treasuryDesk(
  supabase: Client,
  userId: string,
): Promise<Desk> {
  await requireActiveStaff(supabase, userId);
  const [overview, manage, admin] = await Promise.all([
    supabase.rpc("get_treasury_accounts_overview"),
    supabase.rpc("can_manage_users"),
    supabase.rpc("is_current_user_admin"),
  ]);
  if (overview.error) throw overview.error;
  if (manage.error) throw manage.error;
  if (admin.error) throw admin.error;
  const data = (overview.data ?? {}) as Row;
  if (data["ok"] !== true)
    throw apiError(403, "You do not have access to the Treasury.");
  const accounts = (
    Array.isArray(data["accounts"]) ? data["accounts"] : []
  ) as Row[];
  const fundable = new Set(
    fundableAccounts(
      accounts.map((a) => ({
        code: String(a["code"]),
        kind: String(a["kind"]),
      })),
    ).map((a) => a.code),
  );
  const names = new Map(
    accounts.map((a) => [String(a["code"]), String(a["name"])]),
  );
  return {
    canAct: data["is_super_admin"] === true,
    canSeeMovements: manage.data === true,
    canSeeStatements: admin.data === true,
    accountTotal: num(data["expected_float"]),
    yoBalance: num(data["yo_balance"]),
    yoSyncedAt: iso(data["yo_synced_at"]),
    gosenteBalance: num(data["gosente_balance"]),
    bankBalance: num(data["bank_balance"]),
    difference: num(data["drift"]),
    accounts: accounts.map((a) => {
      const balance = num(a["balance"]);
      const alertLevel = num(a["low_balance_threshold"]);
      return {
        code: String(a["code"]),
        name: String(a["name"]),
        description: text(a["description"]),
        balance,
        alertLevel,
        low: alertLevel > 0 && balance < alertLevel,
        fundable: fundable.has(String(a["code"])),
      };
    }),
    alerts: (
      (Array.isArray(data["alerts"]) ? data["alerts"] : []) as Row[]
    ).flatMap((alert) => {
      const at = iso(alert["created_at"]);
      return at
        ? [
            {
              id: String(alert["id"]),
              account:
                names.get(String(alert["account_code"])) ??
                String(alert["account_code"]),
              message: String(alert["message"] ?? ""),
              at,
            },
          ]
        : [];
    }),
  };
}

export async function treasuryMovements(
  supabase: Client,
  userId: string,
  account: string,
): Promise<z.infer<typeof TreasuryMovementsOutput>> {
  const desk = await treasuryDesk(supabase, userId);
  const found = desk.accounts.find((a) => a.code === account);
  if (!found) throw apiError(404, "Account not found");
  if (!desk.canSeeMovements)
    throw apiError(403, "Account movements are open to administrators only.");
  const { data, error } = await supabase
    .from("treasury_account_entries")
    .select(
      "id, direction, amount, balance_after, counter_account, reference, related_user_email, related_user_name, description, performed_by, metadata, created_at",
    )
    .eq("account_code", account)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const names = new Map(desk.accounts.map((a) => [a.code, a.name]));
  return {
    account: found.name,
    movements: (data ?? []).map((row) => ({
      id: row.id,
      moneyIn: row.direction === "credit",
      amount: num(row.amount),
      balanceAfter: num(row.balance_after),
      description: row.description || "Movement",
      reference: row.reference || null,
      person: row.related_user_name || row.related_user_email || null,
      otherAccount: row.counter_account
        ? (names.get(row.counter_account) ?? row.counter_account)
        : null,
      details: [
        { label: "Account", value: found.name },
        {
          label: "Other account",
          value: row.counter_account
            ? (names.get(row.counter_account) ?? row.counter_account)
            : "None",
        },
        {
          label: "Person",
          value:
            row.related_user_name || row.related_user_email || "Not recorded",
        },
        { label: "Reference", value: row.reference || "Not recorded" },
        {
          label: "Account balance after",
          value: money(num(row.balance_after)),
        },
        { label: "Entered by", value: row.performed_by || "The system" },
        { label: "Movement number", value: row.id },
        ...savedDetails(row.metadata),
      ],
      at: new Date(row.created_at).toISOString(),
    })),
  };
}

/** Whoever may read staff statements: administrators only, as on the website's Treasury. */
async function requireStatementReader(supabase: Client, userId: string) {
  await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.rpc("is_current_user_admin");
  if (error) throw error;
  if (data !== true)
    throw apiError(403, "Staff statements are open to administrators only.");
}

export async function treasuryStaff(
  supabase: Client,
  userId: string,
): Promise<z.infer<typeof TreasuryStaffOutput>> {
  await requireStatementReader(supabase, userId);
  const { data, error } = await supabase
    .from("employees")
    .select("id, name, department, wallet_account_number, disabled")
    .order("name")
    .limit(1000);
  if (error) throw error;
  return {
    staff: (data ?? []).map((row) => ({
      id: row.id,
      name: row.name || "Unnamed",
      department: text(row.department),
      walletAccount: text(row.wallet_account_number),
      blocked: row.disabled === true,
    })),
  };
}

const LEDGER_PAGE = 1000;

/** One person's wallet statement, read from the same ledger and with the same rules as their own statement. */
export async function staffStatement(
  supabase: Client,
  userId: string,
  staff: string,
  skip = 0,
): Promise<z.infer<typeof TreasuryStatementOutput>> {
  await requireStatementReader(supabase, userId);
  const person = await supabase
    .from("employees")
    .select(
      "id, name, email, auth_user_id, department, wallet_account_number, disabled",
    )
    .eq("id", staff)
    .maybeSingle();
  if (person.error) throw person.error;
  if (!person.data) throw apiError(404, "Staff member not found");
  const employee = person.data;
  // The ledger is keyed by the unified user number, which is not always the sign-in number saved on the staff record.
  let unified: string | null = null;
  if (employee.email) {
    const resolved = await supabase.rpc("get_unified_user_id", {
      input_email: employee.email,
    });
    if (resolved.error) throw resolved.error;
    unified =
      typeof resolved.data === "string" && resolved.data ? resolved.data : null;
  }
  const ids = [
    ...new Set(
      [unified, employee.auth_user_id, employee.id].filter((id): id is string =>
        Boolean(id),
      ),
    ),
  ];
  const balanceOf = unified ?? employee.auth_user_id;
  const entries: LedgerEntry[] = [];
  for (let offset = 0; offset <= 100_000; offset += LEDGER_PAGE) {
    const { data, error } = await supabase
      .from("wallet_statement_entries")
      .select(
        "id, created_at, entry_type, source_category, amount, reference, metadata",
      )
      .in("user_id", ids)
      .in("entry_type", WALLET_TYPES)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + LEDGER_PAGE - 1);
    if (error) throw error;
    entries.push(...((data ?? []) as LedgerEntry[]));
    if ((data ?? []).length < LEDGER_PAGE) break;
  }
  const statement = walletStatement(entries, skip);
  let balance = statement.moneyIn - statement.moneyOut;
  if (balanceOf) {
    const saved = await supabase.rpc("get_effective_wallet_balance", {
      p_user_id: balanceOf,
    });
    if (saved.error) throw saved.error;
    balance = num(saved.data);
  }
  return {
    name: employee.name || "Unnamed",
    department: text(employee.department),
    walletAccount: text(employee.wallet_account_number),
    blocked: employee.disabled === true,
    balance,
    ...statement,
  };
}

/** The same action sent twice within two minutes (a second tap, a retry after a lost answer) is refused, not repeated. */
async function sentJustNow(
  supabase: Client,
  account: string,
  direction: "credit" | "debit",
  amount: number,
  prefix: string,
  now: Date,
): Promise<boolean> {
  const { data: me, error: meError } = await supabase.rpc("current_user_email");
  if (meError) throw meError;
  const { data, error } = await supabase
    .from("treasury_account_entries")
    .select("id")
    .eq("account_code", account)
    .eq("direction", direction)
    .eq("amount", amount)
    .eq("performed_by", me ?? "")
    .like("reference", `${prefix}%`)
    .gte("created_at", new Date(now.getTime() - 120_000).toISOString())
    .limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

const outcome = (
  answer: unknown,
  done: string,
): z.infer<typeof TreasuryActionOutput> => {
  const result = (answer ?? {}) as Row;
  return result["ok"] === false
    ? {
        ok: false,
        message: `${String(result["error"] ?? "The treasury refused this")}. Nothing was changed.`,
      }
    : { ok: true, message: done };
};

export async function fundAccount(
  supabase: Client,
  userId: string,
  entry: z.infer<typeof TreasuryFundInput>,
  now: Date = new Date(),
): Promise<z.infer<typeof TreasuryActionOutput>> {
  const desk = await treasuryDesk(supabase, userId);
  if (!desk.canAct)
    throw apiError(403, "Only the Super Admin can fund treasury accounts.");
  const accounts = desk.accounts.map((a) => ({
    code: a.code,
    kind: a.fundable ? "account" : "holding",
    balance: a.balance,
    name: a.name,
  }));
  const problem = fundProblem(entry, accounts);
  if (problem) return { ok: false, message: problem };
  const name =
    desk.accounts.find((a) => a.code === entry.account)?.name ?? entry.account;
  if (
    await sentJustNow(
      supabase,
      entry.account,
      "credit",
      entry.amount,
      "FUND-",
      now,
    )
  )
    return {
      ok: false,
      message: `${name} was funded with ${money(entry.amount)} a moment ago. It was not funded twice; wait two minutes to fund the same amount again.`,
    };
  const { data, error } = await supabase.rpc("treasury_fund_account", {
    p_account: entry.account,
    p_amount: entry.amount,
    p_channel: entry.channel,
    ...(entry.note ? { p_description: entry.note } : {}),
  });
  if (error) throw error;
  return outcome(data, `${name} was funded with ${money(entry.amount)}.`);
}

export async function moveFunds(
  supabase: Client,
  userId: string,
  entry: z.infer<typeof TreasuryMoveInput>,
  now: Date = new Date(),
): Promise<z.infer<typeof TreasuryActionOutput>> {
  const desk = await treasuryDesk(supabase, userId);
  if (!desk.canAct)
    throw apiError(
      403,
      "Only the Super Admin can move money between accounts.",
    );
  const accounts = desk.accounts.map((a) => ({
    code: a.code,
    kind: a.fundable ? "account" : "holding",
    balance: a.balance,
    name: a.name,
  }));
  const problem = moveProblem(entry, accounts);
  if (problem) return { ok: false, message: problem };
  const name = (code: string) =>
    desk.accounts.find((a) => a.code === code)?.name ?? code;
  if (
    await sentJustNow(supabase, entry.from, "debit", entry.amount, "MOVE-", now)
  )
    return {
      ok: false,
      message: `${money(entry.amount)} left ${name(entry.from)} a moment ago. It was not moved twice; wait two minutes to move the same amount again.`,
    };
  const { data, error } = await supabase.rpc("treasury_move_funds", {
    p_from: entry.from,
    p_to: entry.to,
    p_amount: entry.amount,
    ...(entry.note ? { p_description: entry.note } : {}),
  });
  if (error) throw error;
  return outcome(
    data,
    `${money(entry.amount)} moved from ${name(entry.from)} to ${name(entry.to)}.`,
  );
}
