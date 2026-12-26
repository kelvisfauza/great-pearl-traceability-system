// The phone's Trade screen: the saved reference prices and the daily price history, read as the signed-in caller.
// View-only; setting prices and the approval of a price change stay on the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { TradeDeskOutput } from "./api-schemas/trade";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;

/** The caller's staff record, refused unless they may open Trade (Data Analysis staff and administrators). */
export async function requireTradeStaff(supabase: Client, userId: string) {
  const employee = await requireActiveStaff(supabase, userId);
  const [allowed, admin] = await Promise.all([supabase.rpc("user_has_permission", { permission_name: "Data Analysis" }), supabase.rpc("is_current_user_admin")]);
  if (allowed.error) throw allowed.error;
  if (admin.error) throw admin.error;
  if (allowed.data !== true && admin.data !== true) throw apiError(403, "You do not have access to Trade.");
  return employee;
}

// A saved figure, or nothing: zero and blanks are "not saved", never replaced by a default.
const saved = (value: unknown): number | null => {
  const n = Number(value);
  return value === null || value === undefined || !Number.isFinite(n) || n <= 0 ? null : n;
};

type PriceRow = Database["public"]["Tables"]["market_prices"]["Row"];

function localList(p: PriceRow | null): [string, unknown][] {
  return p
    ? [
        ["Drugar (local)", p.drugar_local],
        ["Wugar (local)", p.wugar_local],
        ["Robusta FAQ (local)", p.robusta_faq_local],
        ["Sorted", p.sorted_price],
        ["Parchment", p.parchment_price],
        ["Parchment premium", p.parchment_premium],
        ["Kyarumba sorted", p.kyarumba_sorted],
        ["Kyarumba ordinary", p.kyarumba_ordinary],
        ["Kyarumba undergrades", p.kyarumba_undergrades],
        ["Rubirizi Drugar clean", p.rubirizi_drugar_clean],
        ["Rubirizi ordinary", p.rubirizi_ordinary],
      ]
    : [];
}


/**
 * The saved buying prices anyone may see: on the phone's sign-in screen (nobody signed in) and on the Dashboard.
 * Read with the server key because these few figures are the ones already texted to suppliers and shown on the
 * office screen; market references, quality terms and history stay behind Trade access.
 */
export async function buyingPriceBoard() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: p, error } = await supabaseAdmin.from("market_prices").select("*").eq("price_type", "reference_prices").maybeSingle();
  if (error) throw error;
  const stamp = p?.last_updated ?? p?.updated_at ?? null;
  return {
    updatedAt: stamp ? new Date(stamp).toISOString() : null,
    buying: p ? [{ coffee: "Arabica", price: saved(p.arabica_buying_price) }, { coffee: "Robusta", price: saved(p.robusta_buying_price) }] : [],
    localPrices: localList(p).flatMap(([label, value]) => {
      const price = saved(value);
      return price === null ? [] : [{ label, price }];
    }),
  };
}

export async function tradeDesk(supabase: Client): Promise<z.infer<typeof TradeDeskOutput>> {
  const [prices, history] = await Promise.all([
    supabase.from("market_prices").select("*").eq("price_type", "reference_prices").maybeSingle(),
    supabase.from("price_history").select("price_date, arabica_buying_price, robusta_buying_price, sorted_price, recorded_by").order("price_date", { ascending: false }).limit(30),
  ]);
  if (prices.error) throw prices.error;
  if (history.error) throw history.error;
  const p = prices.data;
  const local = localList(p);
  const stamp = p?.last_updated ?? p?.updated_at ?? null;
  return {
    updatedAt: stamp ? new Date(stamp).toISOString() : null,
    iceArabica: saved(p?.ice_arabica),
    robustaInternational: saved(p?.robusta),
    exchangeRate: saved(p?.exchange_rate),
    buying: p
      ? [
          { coffee: "Arabica", price: saved(p.arabica_buying_price), outturn: saved(p.arabica_outturn), moisture: saved(p.arabica_moisture), foreignMatter: saved(p.arabica_fm) },
          { coffee: "Robusta", price: saved(p.robusta_buying_price), outturn: saved(p.robusta_outturn), moisture: saved(p.robusta_moisture), foreignMatter: saved(p.robusta_fm) },
        ]
      : [],
    localPrices: local.flatMap(([label, value]) => {
      const price = saved(value);
      return price === null ? [] : [{ label, price }];
    }),
    history: (history.data ?? []).map((row) => ({
      day: row.price_date,
      arabica: saved(row.arabica_buying_price),
      robusta: saved(row.robusta_buying_price),
      sorted: saved(row.sorted_price),
      recordedBy: row.recorded_by || null,
    })),
  };
}
