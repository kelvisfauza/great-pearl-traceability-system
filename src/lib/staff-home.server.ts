// Server-only reads for the phone home screen. Every read runs as the signed-in caller, so the existing
// access rules decide what comes back.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import { staffAccess } from "./staffAccess";
import { transactionTitle } from "./staffHome";

type Client = SupabaseClient<Database>;

const ENTRY_TYPES = [
  "LOYALTY_REWARD",
  "BONUS",
  "DEPOSIT",
  "WITHDRAWAL",
  "ADJUSTMENT",
  "REVERSAL",
  "MONTHLY_SALARY",
  "ADVANCE_RECOVERY",
  "LOAN_DISBURSEMENT",
  "LOAN_REPAYMENT",
  "LOAN_RECOVERY",
  "HOST_MEETING_BONUS",
  "MEETING_ATTENDANCE_BONUS",
  "FEE", "WITHDRAW_FEE", "GOSENTE_FEE", "REFUND",
];

/** The caller's staff record, refused when the account is disabled, inactive or has no staff record. */
export async function requireActiveStaff(supabase: Client, userId: string) {
  const { data: employee, error } = await supabase
    .from("employees")
    .select("name, email, department, role, disabled, status")
    .eq("auth_user_id", userId)
    .maybeSingle();
  if (error) throw error;
  // A trusted device is assumed here: only the account state matters for reading one's own records.
  const access = staffAccess(employee, { is_trusted: true, rejected_at: null });
  if (!employee || access !== "granted") throw apiError(403, "This account cannot use the app.");
  return { ...employee, email: employee.email.trim().toLowerCase() };
}

function isoTimestamp(value: string): string {
  return new Date(value).toISOString();
}

export interface BalanceCheckStatus {
  nextFee: number;
  shownToday: boolean;
}

export async function balanceCheckStatus(supabase: Client): Promise<BalanceCheckStatus> {
  const { data, error } = await supabase.rpc("balance_check_status");
  if (error) throw error;
  const status = (data ?? {}) as { checks_today?: unknown; next_fee?: unknown };
  return { nextFee: Number(status.next_fee) || 0, shownToday: Number(status.checks_today) > 0 };
}

/** Balance and the last movements for the caller's own wallet, worked out by the same routines as the website. */
export async function readWallet(supabase: Client, userId: string, email: string, feeCharged: number) {
  const { data: balanceRows, error: balanceError } = await supabase.rpc("get_user_balance_safe", {
    user_email: email,
  });
  if (balanceError) throw balanceError;
  const row = balanceRows?.[0];

  const { data: unified } = await supabase.rpc("get_unified_user_id", { input_email: email });
  const walletUserId = typeof unified === "string" && unified ? unified : userId;

  const { data: entries, error: entriesError } = await supabase
    .from("wallet_statement_entries")
    .select("id, amount, entry_type, created_at, metadata, reference")
    .eq("user_id", walletUserId)
    .eq("is_hidden", false)
    .in("entry_type", ENTRY_TYPES)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    // The phone shows the three newest only; the rest is in the paid statement.
    .limit(3);
  if (entriesError) throw entriesError;

  return {
    balance: Number(row?.wallet_balance) || 0,
    pendingWithdrawals: Number(row?.pending_withdrawals) || 0,
    available: Number(row?.available_balance) || 0,
    feeCharged,
    // The statement view's columns are typed as optional; every real line carries all of them.
    transactions: (entries ?? []).flatMap((entry) =>
      entry.id && entry.entry_type && entry.created_at
        ? [
            {
              id: entry.id,
              title: transactionTitle({ ...entry, entry_type: entry.entry_type, amount: entry.amount ?? 0 }),
              amount: Number(entry.amount) || 0,
              createdAt: isoTimestamp(entry.created_at),
            },
          ]
        : [],
    ),
  };
}
