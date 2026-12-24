// System Settings controls on the phone: the plain saved choices (src/lib/settingsControls.ts) read and saved as the
// administrator who asks, into the same records the website controls write, and three view-only lists.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { SaveSettingsControlInput, SaveSettingsControlOutput, SettingsControlOutput, SettingsRecordsOutput } from "./api-schemas/settings-controls";
import { PAYOUT_STAGE_LABEL, payoutStage, type PayoutStage } from "./payoutStage";
import { changedValues, readValues, settingsControl, valuesProblem, writeValues, type ControlDef, type Stored, type Value, type Values } from "./settingsControls";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Json = Database["public"]["Tables"]["system_settings"]["Row"]["setting_value"];
type Control = z.infer<typeof SettingsControlOutput>;
const isObject = (value: unknown): value is Stored => typeof value === "object" && value !== null && !Array.isArray(value);
const stamp = (value: string | null | undefined) => (value ? new Date(value).toISOString() : null);

/** The website opens System Settings to Administrators and the Super Admin only; so does the phone. */
async function requireAdministrator(supabase: Client, userId: string) {
  const staff = await requireActiveStaff(supabase, userId);
  const { data, error } = await supabase.rpc("is_current_user_administrator");
  if (error) throw error;
  if (data !== true) throw apiError(403, "System Settings is open to administrators only.");
  return staff;
}

function findControl(id: string): ControlDef {
  const def = settingsControl(id);
  if (!def) throw apiError(404, "This control has no screen in the app.");
  return def;
}

interface Saved {
  stored: Stored;
  savedAt: string | null;
  savedBy: string | null;
}

async function load(supabase: Client, def: ControlDef): Promise<Saved> {
  if (def.store.kind === "setting") {
    const { data, error } = await supabase.from("system_settings").select("setting_value, updated_at").eq("setting_key", def.store.key).maybeSingle();
    if (error) throw error;
    const stored = isObject(data?.setting_value) ? data.setting_value : {};
    return { stored, savedAt: stamp(data?.updated_at), savedBy: typeof stored["changed_by"] === "string" ? stored["changed_by"] : null };
  }
  if (def.store.kind === "tv") {
    const { data, error } = await supabase.from("display_tv_settings").select("speed, ticker_items, custom_slides, hidden_slides, updated_at, updated_by").eq("id", 1).maybeSingle();
    if (error) throw error;
    if (!data) return { stored: {}, savedAt: null, savedBy: null };
    return { stored: { speed: Number(data.speed), ticker_items: data.ticker_items ?? [], custom_slides: data.custom_slides ?? [], hidden_slides: data.hidden_slides ?? [] }, savedAt: stamp(data.updated_at), savedBy: data.updated_by ?? null };
  }
  const { data, error } = await supabase.rpc("get_loyalty_awards_status");
  if (error) throw error;
  const stored = isObject(data) ? data : {};
  return { stored, savedAt: typeof stored["changed_at"] === "string" ? stamp(stored["changed_at"]) : null, savedBy: typeof stored["changed_by"] === "string" ? stored["changed_by"] : null };
}

function shape(def: ControlDef, saved: Saved): Control {
  const values = readValues(def, saved.stored);
  return {
    id: def.id,
    title: def.title,
    intro: def.intro,
    note: def.note ?? null,
    sections: def.sections(saved.stored).map((section) => ({
      title: section.title,
      intro: section.intro ?? null,
      fields: section.fields.map((field) => ({
        key: field.key,
        kind: field.kind,
        label: field.label,
        help: field.help ?? null,
        unit: field.unit ?? null,
        min: field.min ?? null,
        max: field.max ?? null,
        whole: field.whole !== false,
        maxLength: field.maxLength ?? null,
        maxItems: field.maxItems ?? null,
      })),
    })),
    values: Object.entries(values).map(([key, value]) => ({
      key,
      on: typeof value === "boolean" ? value : null,
      number: typeof value === "number" ? value : null,
      text: typeof value === "string" ? value : null,
      items: Array.isArray(value) ? value : null,
    })),
    seen: saved.savedAt ?? "never",
    savedAt: saved.savedAt,
    savedBy: saved.savedBy,
  };
}

export async function getSettingsControl(supabase: Client, userId: string, id: string): Promise<Control> {
  await requireAdministrator(supabase, userId);
  const def = findControl(id);
  return shape(def, await load(supabase, def));
}

/** Saves the changed answers of one control, as the administrator, into the record its website control writes. */
export async function saveSettingsControl(supabase: Client, userId: string, input: z.infer<typeof SaveSettingsControlInput>): Promise<z.infer<typeof SaveSettingsControlOutput>> {
  const staff = await requireAdministrator(supabase, userId);
  const def = findControl(input.id);
  const saved = await load(supabase, def);
  const refuse = (message: string, needsAgreement = false) => ({ ok: false, message, needsAgreement, control: shape(def, saved) });
  if (input.seen !== (saved.savedAt ?? "never")) return refuse("Someone changed this while you had it open. The saved answers are shown again; nothing of yours was saved.");

  const before = readValues(def, saved.stored);
  const sent: Values = {};
  for (const item of input.values) {
    const value: Value | undefined = item.on ?? item.number ?? item.text ?? item.items;
    if (value === undefined || !(item.key in before) || typeof value !== typeof before[item.key] || Array.isArray(value) !== Array.isArray(before[item.key])) return refuse("This screen is out of date. Pull down to load it again.");
    sent[item.key] = value;
  }
  const changed = changedValues(before, sent);
  if (Object.keys(changed).length === 0) return { ok: true, message: "Nothing was changed.", needsAgreement: false, control: shape(def, saved) };
  const problem = valuesProblem(def, saved.stored, changed, { ...before, ...changed });
  if (problem) return refuse(problem);
  const warning = def.warn ? def.warn(before, { ...before, ...changed }) : null;
  if (warning && input.agreed !== true) return refuse(warning, true);

  const now = new Date().toISOString();
  let message = `${def.title} saved.`;
  if (def.store.kind === "loyalty") {
    const on = changed["on"] === true;
    const { error } = await supabase.rpc("set_loyalty_awards_enabled", { p_enabled: on });
    if (error) return refuse("Loyalty could not be changed. Nothing was saved.");
    message = "Loyalty turned off. No loyalty will be credited or paid to anyone.";
    if (on) {
      // As on the website: turning loyalty on tells every active employee.
      const notice = await supabase.functions.invoke("loyalty-reenabled-notify");
      const sentOut = !notice.error && (notice.data as { ok?: unknown } | null)?.ok !== false;
      message = sentOut ? "Loyalty turned on. The confirmations to staff were sent." : "Loyalty turned on, but the confirmation emails and texts to staff were not confirmed.";
    }
  } else if (def.store.kind === "tv") {
    const next = writeValues(def, saved.stored, changed, { email: staff.email, now });
    const { data, error } = await supabase
      .from("display_tv_settings")
      .update({ speed: Number(next["speed"]), ticker_items: next["ticker_items"] as string[], custom_slides: next["custom_slides"] as Json, hidden_slides: next["hidden_slides"] as string[], updated_at: now, updated_by: staff.email })
      .eq("id", 1)
      .select("id");
    if (error || !data?.length) return refuse("The TV display settings were not saved. Only administrators can change them.");
    message = "TV display saved. The TV picks it up within a minute.";
  } else {
    const next = writeValues(def, saved.stored, changed, { email: staff.email, now });
    const { data, error } = await supabase
      .from("system_settings")
      .upsert({ setting_key: def.store.key, setting_value: next as Json, updated_at: now, updated_by: userId }, { onConflict: "setting_key" })
      .select("setting_key");
    // A blocked save returns no rows instead of an error.
    if (error || !data?.length) return refuse("This was not saved. Your account may not change these settings.");
  }
  return { ok: true, message, needsAgreement: false, control: shape(def, await load(supabase, def)) };
}

// ---- View-only lists ----

type Records = z.infer<typeof SettingsRecordsOutput>;
const ROUTE: Record<string, string> = { bulksms: "BulkSMS", yoola: "YoolaSMS", none: "Not sent", not_needed: "Not needed" };
const money = (amount: number) => `UGX ${Math.round(amount || 0).toLocaleString("en-US")}`;

async function messageChecks(supabase: Client): Promise<Records> {
  const { data, error } = await supabase
    .from("sms_evaluations")
    .select("id, created_at, message_type, message_preview, route, rule_decision, ai_importance, ai_repeat, ai_suggested_route, ai_reason, ai_status")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const rows = data ?? [];
  const flag = (r: (typeof rows)[number]) => r.ai_status === "done" && (r.ai_repeat === true || (r.route === "bulksms" && r.ai_suggested_route !== "bulksms"));
  const blocked = rows.filter((r) => r.rule_decision === "blocked_repeat" || r.rule_decision === "blocked_ai").length;
  return {
    id: "message-checks",
    title: "Message checks",
    intro: "Every outgoing text is checked. The same text to the same phone within 20 hours is blocked; codes always go through. The AI reviews other texts and stops ones it judges repeated or not needed.",
    counts: [
      { label: "Recent checks", value: String(rows.length) },
      { label: "Blocked", value: String(blocked) },
      { label: "Flagged by AI", value: String(rows.filter(flag).length) },
    ],
    rows: rows.map((r) => ({
      id: r.id,
      title: r.message_preview ?? "(no words saved)",
      detail: [r.message_type, ROUTE[r.route ?? ""] ?? r.route].filter(Boolean).join(" · ") || null,
      extra:
        r.ai_status === "done"
          ? `AI: ${r.ai_importance ?? "normal"}${r.ai_repeat ? ", looks repeated" : ""}. Suggests ${ROUTE[r.ai_suggested_route ?? ""] ?? r.ai_suggested_route ?? "no change"}. ${r.ai_reason ?? ""}`.trim()
          : r.ai_status === "skipped"
            ? "Not reviewed by AI (a code, or already blocked)."
            : r.ai_status === "failed"
              ? "AI review did not finish."
              : "AI is reviewing.",
      when: stamp(r.created_at),
      badge: r.rule_decision === "blocked_ai" ? "Blocked by AI" : r.rule_decision === "blocked_repeat" ? "Blocked repeat" : "Sent",
      tone: r.rule_decision === "blocked_ai" ? "bad" : r.rule_decision === "blocked_repeat" ? "warn" : flag(r) ? "warn" : "plain",
    })),
  };
}

async function auditHistory(supabase: Client): Promise<Records> {
  const { data, error } = await supabase.from("audit_logs").select("id, action, table_name, reason, performed_by, department, created_at").order("created_at", { ascending: false }).limit(500);
  if (error) throw error;
  const rows = data ?? [];
  return {
    id: "audit",
    title: "Audit history",
    intro: "The 500 newest recorded changes: what was done, to which records and by whom. Search by action, record, person or department.",
    counts: [{ label: "Shown", value: String(rows.length) }],
    rows: rows.map((r) => ({
      id: r.id,
      title: `${r.action.replace(/_/g, " ")} · ${r.table_name.replace(/_/g, " ")}`,
      detail: [r.performed_by, r.department].filter(Boolean).join(" · ") || null,
      extra: r.reason?.trim() || null,
      when: stamp(r.created_at),
      badge: null,
      tone: /delete/.test(r.action) ? "bad" : "plain",
    })),
  };
}

async function payoutStatus(supabase: Client): Promise<Records> {
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const { data, error } = await supabase
    .from("approval_requests")
    .select("id, type, title, amount, requestedby, finance_approved_at, payout_status, payout_ref, payout_error, payout_attempted_at, payout_completed_at")
    .ilike("status", "approved")
    .gte("created_at", since)
    .order("updated_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  const rows = (data ?? []).map((r) => ({ ...r, stage: payoutStage(r) }));
  const stages: PayoutStage[] = ["approved", "pending", "failed", "released"];
  return {
    id: "payouts",
    title: "Payout status",
    intro: "Approved requests in the last 60 days and where each payment stands. Search by name, title or reference.",
    counts: stages.map((stage) => {
      const of = rows.filter((r) => r.stage === stage);
      return { label: PAYOUT_STAGE_LABEL[stage], value: `${of.length} · ${money(of.reduce((sum, r) => sum + (Number(r.amount) || 0), 0))}` };
    }),
    rows: rows.map((r) => ({
      id: r.id,
      title: `${r.title || r.type} · ${money(Number(r.amount) || 0)}`,
      detail: [r.requestedby, r.type, r.payout_ref ? `ref ${r.payout_ref}` : null].filter(Boolean).join(" · ") || null,
      extra: r.stage === "failed" && r.payout_error ? r.payout_error : null,
      when: stamp(r.payout_completed_at ?? r.payout_attempted_at ?? r.finance_approved_at),
      badge: PAYOUT_STAGE_LABEL[r.stage],
      tone: r.stage === "released" ? "good" : r.stage === "failed" ? "bad" : r.stage === "pending" ? "warn" : "plain",
    })),
  };
}

export async function getSettingsRecords(supabase: Client, userId: string, id: string): Promise<Records> {
  await requireAdministrator(supabase, userId);
  if (id === "message-checks") return messageChecks(supabase);
  if (id === "audit") return auditHistory(supabase);
  if (id === "payouts") return payoutStatus(supabase);
  throw apiError(404, "This list has no screen in the app.");
}
