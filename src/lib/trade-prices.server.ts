// Sending the day's buying prices for approval from the phone. The row saved, the correction rule, the
// carried-forward Head Office basis and the email to the administrator are the website price form's own
// (usePriceApprovals.submitForApproval); approval, and everything it sets off, stays where it is.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";
import { buildStationPriceRows, STATION_PRICE_ROWS, type StationParams, type StationPriceValues } from "@/utils/stationPrices";

import type { PriceRequestOutput, SubmitPriceRequestInput, SubmitPriceRequestOutput } from "./api-schemas/trade";
import { priceRequestProblem, priceTargetDay, ugandaDay } from "./priceRequest";
import { requireTradeStaff } from "./trade.server";

type Client = SupabaseClient<Database>;

const APPROVER_EMAIL = "fauzakusa@greatpearlcoffee.com";
const APPROVE_URL = "https://greatpearlfinance.com/v2/admin";
const REJECTED_FOR_MS = 48 * 60 * 60 * 1000;

const positive = (value: unknown): number | null => {
  const n = Number(value);
  return value === null || value === undefined || !Number.isFinite(n) || n <= 0 ? null : n;
};

/** Whether prices for this day are already waiting, approved or recorded: the website reminder's own check. */
async function daySet(supabase: Client, day: string): Promise<boolean> {
  const { data: requests, error } = await supabase.from("price_approval_requests").select("id").eq("target_date", day).in("status", ["pending", "approved"]).limit(1);
  if (error) throw error;
  if (requests && requests.length > 0) return true;
  const { data: recorded, error: historyError } = await supabase.from("price_history").select("id").eq("price_date", day).limit(1);
  if (historyError) throw historyError;
  return !!recorded && recorded.length > 0;
}

export async function priceRequestDesk(supabase: Client, userId: string, now: Date = new Date()): Promise<z.infer<typeof PriceRequestOutput>> {
  const me = await requireTradeStaff(supabase, userId);
  const target = priceTargetDay(now);
  const [todaySet, tomorrowSet, waiting, rejected, current] = await Promise.all([
    daySet(supabase, ugandaDay(now)),
    daySet(supabase, ugandaDay(now, 1)),
    supabase.from("price_approval_requests").select("target_date, submitted_at").eq("submitted_by_email", me.email).eq("status", "pending").order("submitted_at", { ascending: false }).limit(1).maybeSingle(),
    supabase
      .from("price_approval_requests")
      .select("id, rejection_reason, reviewed_by")
      .eq("submitted_by_email", me.email)
      .eq("status", "rejected")
      .gte("reviewed_at", new Date(now.getTime() - REJECTED_FOR_MS).toISOString())
      .order("reviewed_at", { ascending: false })
      .limit(3),
    supabase.from("market_prices").select("*").eq("price_type", "reference_prices").maybeSingle(),
  ]);
  if (waiting.error) throw waiting.error;
  if (rejected.error) throw rejected.error;
  if (current.error) throw current.error;
  const saved = (current.data ?? {}) as Record<string, unknown>;
  return {
    targetDay: target.day,
    nextDay: target.nextDay,
    todaySet,
    tomorrowSet,
    waiting: waiting.data ? { targetDay: waiting.data.target_date ?? null, sentAt: new Date(waiting.data.submitted_at).toISOString() } : null,
    rejected: (rejected.data ?? []).map((row) => ({ id: row.id, reason: row.rejection_reason || null, reviewedBy: row.reviewed_by || null })),
    rows: STATION_PRICE_ROWS.map((row) => ({ key: row.key, location: row.location, quality: row.quality, lastPrice: positive(saved[row.key]) })),
  };
}

export async function submitPriceRequest(
  supabase: Client,
  userId: string,
  entry: z.infer<typeof SubmitPriceRequestInput>,
  now: Date = new Date(),
): Promise<z.infer<typeof SubmitPriceRequestOutput>> {
  const me = await requireTradeStaff(supabase, userId);
  const problem = priceRequestProblem(entry);
  if (problem) return { ok: false, message: problem };

  const { data: mine, error: mineError } = await supabase.from("price_approval_requests").select("id").eq("submitted_by_email", me.email).eq("status", "pending").limit(1);
  if (mineError) throw mineError;
  if (mine && mine.length > 0) return { ok: false, message: "You already have prices waiting for approval. Wait for the review before sending new ones." };

  // A second set of prices on a day that already has approved ones is a correction, as on the website.
  const today = now.toISOString().slice(0, 10);
  const { data: approved, error: approvedError } = await supabase.from("price_approval_requests").select("id").eq("status", "approved").gte("reviewed_at", `${today}T00:00:00`).lte("reviewed_at", `${today}T23:59:59`).limit(1);
  if (approvedError) throw approvedError;
  const correction = !!approved && approved.length > 0;

  const { data: current, error: currentError } = await supabase.from("market_prices").select("*").eq("price_type", "reference_prices").maybeSingle();
  if (currentError) throw currentError;
  const price = (key: keyof StationPriceValues) => entry.prices[key] ?? 0;
  // The Head Office buying prices and their basis are no longer typed: the last approved ones carry forward.
  const kept = (value: unknown) => Number(value) || 0;
  const target = priceTargetDay(now);
  const row = {
    submitted_by: me.name,
    submitted_by_email: me.email,
    ice_arabica: entry.iceArabica,
    robusta: entry.robusta,
    exchange_rate: entry.exchangeRate,
    drugar_local: price("drugar_local"),
    wugar_local: price("wugar_local"),
    robusta_faq_local: price("robusta_faq_local"),
    arabica_outturn: kept(current?.arabica_outturn),
    arabica_moisture: kept(current?.arabica_moisture),
    arabica_fm: kept(current?.arabica_fm),
    arabica_buying_price: kept(current?.arabica_buying_price),
    robusta_outturn: kept(current?.robusta_outturn),
    robusta_moisture: kept(current?.robusta_moisture),
    robusta_fm: kept(current?.robusta_fm),
    robusta_buying_price: kept(current?.robusta_buying_price),
    sorted_price: price("sorted_price"),
    parchment_price: price("parchment_price"),
    parchment_premium: price("parchment_premium"),
    kyarumba_sorted: price("kyarumba_sorted"),
    kyarumba_ordinary: price("kyarumba_ordinary"),
    kyarumba_undergrades: price("kyarumba_undergrades"),
    rubirizi_drugar_clean: price("rubirizi_drugar_clean"),
    rubirizi_ordinary: price("rubirizi_ordinary"),
    notify_suppliers: entry.textSuppliers,
    is_correction: correction,
    status: "pending",
    target_date: target.day,
    station_params: entry.params,
  };
  const { error } = await supabase.from("price_approval_requests").insert(row as never);
  if (error) {
    if (error.code === "42501") return { ok: false, message: "Your account may not send prices for approval." };
    throw error;
  }

  // The prices are saved; an email that fails never turns that into a failure.
  let emailed = true;
  try {
    const text = (n: number) => String(n);
    const stations: StationPriceValues = Object.fromEntries(STATION_PRICE_ROWS.map((r) => [r.key, price(r.key)]));
    const { error: emailError } = await supabase.functions.invoke("send-transactional-email", {
      body: {
        templateName: "price-approval-request",
        recipientEmail: APPROVER_EMAIL,
        data: {
          submittedBy: me.name,
          submittedByEmail: me.email,
          isCorrection: correction,
          iceArabica: text(row.ice_arabica),
          robusta: text(row.robusta),
          exchangeRate: text(row.exchange_rate),
          drugarLocal: text(row.drugar_local),
          wugarLocal: text(row.wugar_local),
          robustaFaqLocal: text(row.robusta_faq_local),
          arabicaOutturn: text(row.arabica_outturn),
          arabicaMoisture: text(row.arabica_moisture),
          arabicaFm: text(row.arabica_fm),
          arabicaBuyingPrice: text(row.arabica_buying_price),
          robustaOutturn: text(row.robusta_outturn),
          robustaMoisture: text(row.robusta_moisture),
          robustaFm: text(row.robusta_fm),
          robustaBuyingPrice: text(row.robusta_buying_price),
          sortedPrice: text(row.sorted_price),
          parchmentPrice: text(row.parchment_price),
          parchmentPremium: text(row.parchment_premium),
          kyarumbaSorted: text(row.kyarumba_sorted),
          kyarumbaOrdinary: text(row.kyarumba_ordinary),
          kyarumbaUndergrades: text(row.kyarumba_undergrades),
          rubiriziDrugarClean: text(row.rubirizi_drugar_clean),
          rubiriziOrdinary: text(row.rubirizi_ordinary),
          stationPrices: buildStationPriceRows(stations, entry.params as StationParams),
          approveUrl: APPROVE_URL,
          submittedAt: now.toLocaleDateString("en-UG", { dateStyle: "full", timeZone: "Africa/Kampala" }),
        },
      },
    });
    emailed = !emailError;
  } catch {
    emailed = false;
  }
  const what = correction ? "The price correction" : "The prices";
  return { ok: true, message: emailed ? `${what} went for approval.` : `${what} are saved and waiting for approval. The email to the approver did not go; tell them to check Approvals.` };
}
