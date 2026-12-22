// Server-only: buying-price requests in the phone's approvals. The list and both decisions run as the
// signed-in administrator, so the saved records' own access rules decide. Approving follows the website's
// Price Approval panel: mark approved, save the prices, then tell staff and suppliers, which the
// resend-price-updates service does once per request (announceRequestId) so the phone need not stay open.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { ApprovalItem } from "./api-schemas/approvals";
import type { Approver } from "./phoneApprovals";
import { approvedPrices, PRICE_APPROVE_NOTICE, priceDayWords, priceFacts, priceReview, type PriceRequestRow } from "./priceApproval";

type Client = SupabaseClient<Database>;

const refused = (message: string) => ({ ok: false, message });
const iso = (value: string | null) => {
  const time = value ? new Date(value) : null;
  return time && !Number.isNaN(time.getTime()) ? time.toISOString() : null;
};
const ugx = (value: unknown) => `UGX ${Number(value ?? 0).toLocaleString("en-US")}`;

export async function listPriceApprovals(supabase: Client, who: Approver): Promise<z.input<typeof ApprovalItem>[]> {
  if (!who.isAdmin) return [];
  const { data, error } = await supabase.from("price_approval_requests").select("*").eq("status", "pending").order("submitted_at", { ascending: true }).limit(20);
  // A failed read is an error, never a queue that looks empty.
  if (error) throw error;
  return (data ?? []).flatMap((row) => {
    const review = priceReview(row, who);
    if (!review) return [];
    const day = priceDayWords(row.target_date);
    return [
      {
        ref: `price:${row.id}`,
        title: row.is_correction ? "Buying price correction" : day ? `Buying prices for ${day}` : "Buying prices",
        type: "Price update",
        requestedBy: row.submitted_by || row.submitted_by_email || "Unknown",
        department: null,
        amount: null,
        description: null,
        stage: "Price approval",
        submittedAt: iso(row.submitted_at),
        version: row.updated_at ?? null,
        canApprove: review.canApprove,
        canReject: true,
        note: review.note,
        approveIsPermanent: false,
        approveLabel: "Approve prices",
        pay: null,
        loan: null,
        confirm: review.canApprove ? PRICE_APPROVE_NOTICE : null,
        facts: priceFacts(row as PriceRequestRow),
      },
    ];
  });
}

export async function decidePrice(
  supabase: Client,
  who: Approver,
  id: string,
  input: { decision: "approve" | "reject"; reason: string; version?: string | null | undefined },
) {
  if (!who.isAdmin) return refused("Only administrators can decide price updates.");
  const found = await supabase.from("price_approval_requests").select("*").eq("id", id).maybeSingle();
  if (found.error) throw found.error;
  const row = found.data;
  const review = row ? priceReview(row, who) : null;
  if (!row || !review) return refused("These prices are no longer waiting for a decision. Refresh the list.");
  if (input.version && row.updated_at && input.version !== row.updated_at) return refused("These prices changed since you opened them. Refresh the list and read them again.");

  const now = new Date().toISOString();
  const reviewer = { reviewed_by: who.name || who.email, reviewed_by_email: who.email, reviewed_at: now };

  if (input.decision === "reject") {
    // Saved only while still waiting, so two administrators cannot both decide.
    const saved = await supabase.from("price_approval_requests").update({ status: "rejected", ...reviewer, rejection_reason: input.reason }).eq("id", id).eq("status", "pending").select("id");
    if (saved.error) throw saved.error;
    if (!saved.data || saved.data.length === 0) return refused("These prices were decided by someone else just now. Refresh the list.");
    return { ok: true, message: `Prices rejected and sent back to ${row.submitted_by || "the analyst"}.` };
  }

  if (!review.canApprove) return refused(review.note ?? "These prices cannot be approved here.");

  const current = await supabase.from("market_prices").select("*").eq("price_type", "reference_prices").maybeSingle();
  if (current.error) throw current.error;

  const claimed = await supabase.from("price_approval_requests").update({ status: "approved", ...reviewer }).eq("id", id).eq("status", "pending").select("id");
  if (claimed.error) throw claimed.error;
  if (!claimed.data || claimed.data.length === 0) return refused("These prices were decided by someone else just now. Refresh the list.");

  const next = approvedPrices(row as Record<string, unknown>, current.data as Record<string, unknown> | null, now);
  const saved = current.data
    ? await supabase.from("market_prices").update(next as never).eq("price_type", "reference_prices").select("id")
    : await supabase.from("market_prices").insert({ ...next, price_type: "reference_prices" } as never).select("id");
  if (saved.error || !saved.data || saved.data.length === 0) {
    // The prices were not saved: the request goes back to waiting, so nothing is approved without its prices.
    const back = await supabase.from("price_approval_requests").update({ status: "pending", reviewed_by: null, reviewed_by_email: null, reviewed_at: null }).eq("id", id).eq("status", "approved").select("id");
    if (saved.error) console.error("Approved prices not saved:", saved.error.message);
    if (back.error || !back.data || back.data.length === 0) {
      return refused("The request was marked approved but the new prices could not be saved. Open Price Approvals on the website and check today's prices.");
    }
    return refused("The new prices could not be saved, so nothing was approved. Try again.");
  }

  // What the website does after saving: the Trade channel post, then the texts and emails.
  const [, notice] = await Promise.allSettled([
    supabase.functions.invoke("teams-notify", {
      body: {
        channel: "trade",
        title: "Daily Buying Prices Updated",
        message: `Arabica buying price: ${ugx(next["arabica_buying_price"])}/kg\nRobusta buying price: ${ugx(next["robusta_buying_price"])}/kg\nDrugar local: ${ugx(next["drugar_local"])}\nWugar local: ${ugx(next["wugar_local"])}\nRobusta FAQ local: ${ugx(next["robusta_faq_local"])}\nSorted price: ${ugx(next["sorted_price"])}\nParchment price: ${ugx(next["parchment_price"])}\nApproved on the phone by ${reviewer.reviewed_by}`,
      },
    }),
    supabase.functions.invoke("resend-price-updates", { body: { announceRequestId: id } }),
  ]);
  const started = notice.status === "fulfilled" && !notice.value.error ? (notice.value.data as { ok?: boolean; staff?: number; suppliers?: number; error?: string } | null) : null;
  if (!started?.ok) {
    console.error("Price notices not started:", notice.status === "fulfilled" ? (notice.value.error?.message ?? started?.error) : notice.reason);
    return { ok: true, message: "Prices approved and active. The texts and emails could not be started from the phone; send them from Price Approvals on the website." };
  }
  return { ok: true, message: `Prices approved and active. Texts and emails are going out to ${started.staff ?? 0} staff and ${started.suppliers ?? 0} suppliers.` };
}
