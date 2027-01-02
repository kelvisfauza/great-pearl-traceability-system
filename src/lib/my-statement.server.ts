// A person's own wallet statement as a PDF on the phone, at the website's price per page. The lines are read as
// the caller with the website statement's rules (visible wallet entries of the unified wallet), the fee is taken
// by the website's own charge_statement_fee as the caller, and the file is kept in a private store the phone
// reaches only through a short-lived link.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { BuyStatementOutput, StatementQuoteOutput } from "./api-schemas/my-statement";
import { requireActiveStaff } from "./staff-home.server";
import { STATEMENT_FEE_PER_PAGE } from "./statementFees";
import { MAX_PAGES, STATEMENT_PERIODS, buildStatementPdf, periodDays, statementLines, statementPrice, type StatementEntry, type StatementPeriod } from "./statementPdf";
import { WALLET_TYPES } from "./walletStatement";

type Client = SupabaseClient<Database>;
const PAGE = 1000;
const BUCKET = "wallet-statements";
const LINK_SECONDS = 15 * 60;
const SITE = "https://greatpearlcoffeesystem.site";

function periodOf(value: string): StatementPeriod {
  const period = STATEMENT_PERIODS.find((known) => known === value);
  if (!period) throw apiError(400, "Choose a period for the statement.");
  return period;
}

async function read(supabase: Client, userId: string, period: StatementPeriod, now: Date) {
  const employee = await requireActiveStaff(supabase, userId);
  const { data: unified } = await supabase.rpc("get_unified_user_id", { input_email: employee.email });
  const walletUserId = typeof unified === "string" && unified ? unified : userId;
  const { from, to } = periodDays(period, now);
  const entries: StatementEntry[] = [];
  for (let offset = 0; offset <= 100_000; offset += PAGE) {
    const { data, error } = await supabase
      .from("wallet_statement_entries")
      .select("id, created_at, entry_type, amount, reference, metadata")
      .eq("user_id", walletUserId)
      .eq("is_hidden", false)
      .in("entry_type", WALLET_TYPES)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    entries.push(...((data ?? []) as StatementEntry[]));
    if ((data ?? []).length < PAGE) break;
  }
  const { data: balanceRows, error: balanceError } = await supabase.rpc("get_user_balance_safe", { user_email: employee.email });
  if (balanceError) throw balanceError;
  const statement = statementLines(entries, from, to);
  return { employee, walletUserId, from, to, statement, price: statementPrice(statement.lines.length), available: Number(balanceRows?.[0]?.available_balance) || 0 };
}

export async function quoteMyStatement(supabase: Client, userId: string, period: string, now = new Date()): Promise<z.infer<typeof StatementQuoteOutput>> {
  const found = await read(supabase, userId, periodOf(period), now);
  return { from: found.from, to: found.to, transactions: found.statement.lines.length, ...found.price, feePerPage: STATEMENT_FEE_PER_PAGE, available: found.available };
}

const refused = (message: string, fee: number, pages: number): z.infer<typeof BuyStatementOutput> => ({ ok: false, message, url: null, fee, pages });

function verificationCode(now: Date): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return `GPCF-DOC-${now.getUTCFullYear()}-${[...bytes].map((byte) => letters[byte % letters.length]).join("")}`;
}

export async function buyMyStatement(supabase: Client, userId: string, input: { period: string; fee: number }, now = new Date()): Promise<z.infer<typeof BuyStatementOutput>> {
  const found = await read(supabase, userId, periodOf(input.period), now);
  const { fee, pages } = found.price;
  if (pages > MAX_PAGES) return refused("That statement is too long. Choose a shorter period.", fee, pages);
  // New transactions since the price was shown can add a page: the person agrees to the new price first.
  if (input.fee !== fee) return refused(`The price is now UGX ${fee.toLocaleString("en-US")} for ${pages} page${pages === 1 ? "" : "s"}. Check it and confirm again.`, fee, pages);
  if (found.available < fee) return refused("There is not enough money in your wallet for this statement.", fee, pages);

  const { data: person } = await supabase.from("employees").select("name, wallet_account_number").eq("auth_user_id", userId).maybeSingle();
  const name = person?.name || found.employee.name || "Staff member";
  const code = verificationCode(now);
  // The verification is registered before the file exists, as for every printed document.
  const registered = await supabase.from("verifications").insert({
    code,
    type: "document",
    subtype: "wallet_statement",
    status: "verified",
    issued_to_name: name,
    issued_at: now.toISOString(),
    reference_no: `${found.from} to ${found.to}`,
    meta: { printed_by: name, pages, source: "phone" },
    created_by: userId,
  });
  if (registered.error) {
    console.error("Statement verification not registered:", registered.error.message);
    return refused("The statement could not be prepared. Nothing was taken from your wallet. Try again.", fee, pages);
  }

  const bytes = await buildStatementPdf({ name, walletAccount: person?.wallet_account_number ?? null, from: found.from, to: found.to, madeAt: now, verificationCode: code, verificationUrl: `${SITE}/verify/${code}`, statement: found.statement });
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const path = `${userId}/${code}.pdf`;
  const stored = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (stored.error) {
    console.error("Statement not stored:", stored.error.message);
    return refused("The statement could not be prepared. Nothing was taken from your wallet. Try again.", fee, pages);
  }

  // Paid only once the file exists; a charge that fails leaves no file behind.
  const charged = await supabase.rpc("charge_statement_fee", { p_user_id: found.walletUserId, p_period_from: found.from, p_period_to: found.to, p_amount: fee, p_pages: pages, p_kind: "statement" });
  if (charged.error) {
    console.error("Statement fee not taken:", charged.error.message);
    await supabaseAdmin.storage.from(BUCKET).remove([path]);
    return refused("The statement fee could not be taken, so no statement was made. Try again.", fee, pages);
  }
  const link = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, LINK_SECONDS, { download: `wallet-statement-${found.from}-to-${found.to}.pdf` });
  if (link.error || !link.data?.signedUrl) {
    console.error("Statement link not made:", link.error?.message);
    return { ok: true, message: "Your statement was made and paid for, but it could not be opened. Do not pay again: tell an administrator.", url: null, fee, pages };
  }
  return { ok: true, message: `Statement ready. UGX ${fee.toLocaleString("en-US")} was taken from your wallet.`, url: link.data.signedUrl, fee, pages };
}
