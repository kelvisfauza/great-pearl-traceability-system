// The daily procurement report from the phone. It saves the same row as the website's Daily Comprehensive
// Report form, as the signed-in caller, and has the existing email service send it to the administrators.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import type { DailyReportEntry, DailyReportOutput, SaveDailyReportOutput } from "./api-schemas/procurement";
import { reportOutcome, reportProblem, reportRow } from "./procurementReport";
import { exactNamePattern, kampalaDay } from "./storeDeliveries";

type Client = SupabaseClient<Database>;
type Entry = z.infer<typeof DailyReportEntry>;
type Today = z.infer<typeof DailyReportOutput>;
type Saved = z.infer<typeof SaveDailyReportOutput>;

/** The email the database knows the caller by: reports are filed, read and edited under it. */
async function callerEmail(supabase: Client): Promise<string> {
  const { data, error } = await supabase.rpc("current_user_email");
  if (error) throw error;
  if (!data) throw new Error("The caller has no email.");
  return data;
}

const REPORT_COLUMNS =
  "id, suppliers_visited, kilograms_purchased, average_price, deliveries_expected, issues, observations, actions_taken, plan_next_day, market_notes, emailed_at";

async function ownReport(supabase: Client, email: string, day: string) {
  const { data, error } = await supabase
    .from("procurement_daily_reports")
    .select(REPORT_COLUMNS)
    .eq("report_date", day)
    .ilike("submitted_by_email", exactNamePattern(email))
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Whether the caller has filed today's report. */
export async function reportFiledToday(supabase: Client, day: string): Promise<boolean> {
  return (await ownReport(supabase, await callerEmail(supabase), day)) !== null;
}

/** Today's report as the caller left it, or nothing when it is not filed yet. */
export async function dailyReport(
  supabase: Client,
  employee: { name: string | null },
  now: Date = new Date(),
): Promise<Today> {
  const email = await callerEmail(supabase);
  const day = kampalaDay(now);
  const report = await ownReport(supabase, email, day);
  return {
    date: day,
    filingAs: employee.name || email,
    report: report && {
      suppliersVisited: Number(report.suppliers_visited) || 0,
      kilogramsPurchased: Number(report.kilograms_purchased) || 0,
      averagePrice: Number(report.average_price) || 0,
      observations: report.observations ?? "",
      issues: report.issues ?? "",
      actionsTaken: report.actions_taken ?? "",
      deliveriesExpected: report.deliveries_expected ?? "",
      marketNotes: report.market_notes ?? "",
      planNextDay: report.plan_next_day ?? "",
      emailed: report.emailed_at !== null,
    },
  };
}

/**
 * Files today's report, or updates it when the caller already filed one today (one report per person per day),
 * then asks the email service to send it. A failed email leaves the report saved and says so.
 */
export async function saveDailyReport(
  supabase: Client,
  employee: { name: string | null },
  entry: Entry,
  now: Date = new Date(),
): Promise<Saved> {
  const problem = reportProblem(entry);
  if (problem) return { ok: false, message: problem, emailed: false };

  const email = await callerEmail(supabase);
  const day = kampalaDay(now);
  const row = {
    ...reportRow(entry),
    report_date: day,
    submitted_by_email: email,
    submitted_by_name: employee.name || email,
  };

  let reportId = (await ownReport(supabase, email, day))?.id;
  if (!reportId) {
    const created = await supabase.from("procurement_daily_reports").insert(row).select("id").single();
    // The same report sent twice at once: the first one is saved, so this one updates it.
    if (created.error?.code === "23505") reportId = (await ownReport(supabase, email, day))?.id;
    else if (created.error) throw created.error;
    else return send(supabase, created.data.id);
  }
  if (!reportId) throw new Error("Today's report could not be found after saving.");
  const updated = await supabase.from("procurement_daily_reports").update(row).eq("id", reportId).select("id");
  if (updated.error) throw updated.error;
  if (!updated.data?.length)
    return { ok: false, message: "Today's report could not be changed. Reports can only be edited on the day they are filed.", emailed: false };
  return send(supabase, reportId);
}

async function send(supabase: Client, reportId: string): Promise<Saved> {
  const { data, error } = await supabase.functions.invoke("procurement-daily-report", { body: { reportId } });
  const answer = (data ?? null) as { ok?: boolean; sent?: number; error?: string } | null;
  if (error || answer?.ok !== true) console.error("Daily procurement report not emailed:", error?.message ?? answer?.error);
  return { ok: true, ...reportOutcome(error ? null : answer) };
}
