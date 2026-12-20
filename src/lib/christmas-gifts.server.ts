// Christmas gifts on the phone: the management list, an Administrator's assessment and a separate approver's decision.
// Every save goes through the website's own routine, christmas_gift_action, as the signed-in caller, so who may
// assess, who may decide and the amount stay one rule set. Nothing here pays a gift: a wallet is credited only
// when the employee opens an approved gift.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { AssessGiftInput, ChristmasGiftsOutput, DecideGiftInput, GiftActionOutput } from "./api-schemas/christmas-gifts";
import { giftAssessmentProblem, giftDecisionProblem, giftScoreAmount, giftStateLabel, giftWork, type GiftViewer } from "./christmasGiftDesk";
import { requireActiveStaff } from "./staff-home.server";

type Client = SupabaseClient<Database>;
type Answer = z.infer<typeof GiftActionOutput>;
const YEAR = 2026;
const ugx = (amount: number) => `UGX ${amount.toLocaleString("en-US")}`;

async function viewer(supabase: Client, userId: string): Promise<GiftViewer & { administrator: boolean }> {
  await requireActiveStaff(supabase, userId);
  const [me, admin, finance, administrator] = await Promise.all([
    supabase.from("employees").select("id").eq("auth_user_id", userId).maybeSingle(),
    supabase.rpc("is_current_user_admin"),
    supabase.rpc("can_process_finance"),
    supabase.rpc("is_current_user_administrator"),
  ]);
  for (const result of [me, admin, finance, administrator]) if (result.error) throw result.error;
  if (!me.data) throw apiError(403, "This account cannot use the app.");
  return { userId, employeeId: me.data.id, canAssess: admin.data === true, canDecide: finance.data === true, administrator: administrator.data === true };
}

async function readAwards(supabase: Client) {
  const { data, error } = await supabase
    .from("christmas_gift_awards")
    .select("id, employee_id, performance_score, amount, review_evidence, reviewed_by, reviewed_email, finance_by, status, reference, created_at")
    .eq("year", YEAR)
    .order("created_at", { ascending: false })
    .range(0, 999);
  if (error) throw error;
  return data ?? [];
}

async function readVouchers(supabase: Client) {
  const { data, error } = await supabase
    .from("christmas_vouchers")
    .select("id, employee_id, employee_name, voucher_amount, performance_rank, performance_score")
    .eq("year", YEAR)
    .order("performance_rank")
    .range(0, 999);
  if (error) throw error;
  return data ?? [];
}

/** What waits for this person on the home screen; null for staff who neither assess nor decide gifts. */
export async function giftCounts(supabase: Client, userId: string): Promise<{ waiting: number; toAssess: number } | null> {
  const me = await viewer(supabase, userId);
  if (!me.canAssess && !me.canDecide) return null;
  const [awards, vouchers] = await Promise.all([readAwards(supabase), me.administrator ? readVouchers(supabase) : Promise.resolve([])]);
  return giftWork(awards, vouchers.map((voucher) => String(voucher.employee_id)), me);
}

export async function giftDesk(supabase: Client, userId: string): Promise<z.infer<typeof ChristmasGiftsOutput>> {
  const me = await viewer(supabase, userId);
  const manages = me.canAssess || me.canDecide;
  const [awards, vouchers, people] = await Promise.all([
    readAwards(supabase),
    me.administrator ? readVouchers(supabase) : Promise.resolve(null),
    me.canAssess
      ? supabase.from("employees").select("id, name").ilike("status", "active").or("disabled.is.null,disabled.eq.false").order("name").range(0, 999)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (people.error) throw people.error;
  // Only administrators may read staff records, so a Finance approver's names come from the staff directory.
  // A failed name read leaves the gifts listed without names rather than hiding them.
  const directory = manages && !me.canAssess ? await supabase.rpc("get_employee_directory") : null;
  const names = new Map<string, string>();
  for (const voucher of vouchers ?? []) names.set(String(voucher.employee_id), voucher.employee_name);
  for (const person of people.data ?? []) names.set(person.id, person.name);
  if (directory && !directory.error && Array.isArray(directory.data)) for (const person of directory.data) names.set(person.id, person.name);
  const assessed = new Set(awards.map((award) => award.employee_id));
  const mine = awards.find((award) => award.employee_id === me.employeeId) ?? null;

  return {
    canAssess: me.canAssess,
    canDecide: me.canDecide,
    myGift: mine
      ? { state: giftStateLabel(mine.status), amount: mine.status === "paid" ? Number(mine.amount) : null }
      : manages
        ? null
        : { state: "Waiting for management assessment", amount: null },
    awards: manages
      ? awards.map((award) => {
          const whyNot = giftDecisionProblem(award, me);
          return {
            id: award.id,
            employee: names.get(award.employee_id) ?? "Employee",
            score: Number(award.performance_score),
            amount: Number(award.amount),
            evidence: award.review_evidence,
            assessedBy: award.reviewed_email,
            state: giftStateLabel(award.status),
            waiting: award.status === "pending_finance",
            canDecide: whyNot === null,
            whyNot: award.status === "pending_finance" ? whyNot : null,
            reference: award.reference,
          };
        })
      : [],
    vouchers: vouchers
      ? vouchers.map((voucher) => {
          const employeeId = String(voucher.employee_id);
          const done = assessed.has(employeeId);
          return {
            id: String(voucher.id),
            employeeId,
            employee: voucher.employee_name,
            rank: Number(voucher.performance_rank) || 0,
            score: Number(voucher.performance_score) || 0,
            amount: Number(voucher.voucher_amount) || 0,
            assessed: done,
            canAssess: me.canAssess && !done && employeeId !== me.employeeId && (people.data ?? []).some((person) => person.id === employeeId),
          };
        })
      : null,
    staff: me.canAssess ? (people.data ?? []).filter((person) => person.id !== me.employeeId && !assessed.has(person.id)).map((person) => ({ id: person.id, name: person.name })) : [],
  };
}

function routineAnswer(data: unknown): { ok: boolean; error: string } {
  const result = (data && typeof data === "object" ? data : {}) as { ok?: unknown; error?: unknown };
  return { ok: result.ok === true, error: typeof result.error === "string" ? result.error : "" };
}

export async function assessGift(supabase: Client, userId: string, entry: z.infer<typeof AssessGiftInput>): Promise<Answer> {
  const me = await viewer(supabase, userId);
  if (!me.canAssess) return { ok: false, message: "Only an Administrator can assess Christmas gifts. Nothing was saved." };
  const problem = giftAssessmentProblem({ score: entry.score, evidence: entry.evidence, own: entry.employeeId === me.employeeId });
  if (problem) return { ok: false, message: problem };
  const amount = giftScoreAmount(entry.score) ?? 0;
  if (amount !== entry.seenAmount)
    return { ok: false, message: `The gift for ${entry.score}% is ${ugx(amount)}, not ${ugx(entry.seenAmount)}. Check the amount and send it again. Nothing was saved.` };

  const { data, error } = await supabase.rpc("christmas_gift_action", { p_action: "review", p_employee_id: entry.employeeId, p_score: entry.score, p_evidence: entry.evidence.trim() });
  if (error) throw error;
  const result = routineAnswer(data);
  if (result.ok) return { ok: true, message: `Assessment sent. The gift of ${ugx(amount)} now waits for a different approver. Nothing is paid until it is approved and opened.` };
  if (/already has/i.test(result.error)) {
    // A save sent twice is one assessment: the first is found again rather than refused as a new problem.
    const existing = (await readAwards(supabase)).find((award) => award.employee_id === entry.employeeId);
    if (existing && existing.reviewed_by === userId && Number(existing.performance_score) === entry.score)
      return { ok: true, message: "This assessment was already sent and is waiting for approval. It was not sent twice." };
    return { ok: false, message: "This employee already has a 2026 assessment, so a second one was not saved." };
  }
  return { ok: false, message: `${result.error || "The assessment could not be saved"}. Nothing was saved.` };
}

export async function decideGift(supabase: Client, userId: string, entry: z.infer<typeof DecideGiftInput>): Promise<Answer> {
  const me = await viewer(supabase, userId);
  const award = (await readAwards(supabase)).find((row) => row.id === entry.awardId);
  if (!award) return { ok: false, message: "This gift was not found. Refresh the list." };
  const target = entry.decision === "approve" ? "ready" : "rejected";
  const word = entry.decision === "approve" ? "approved" : "rejected";
  if (award.status === target && award.finance_by === userId) return { ok: true, message: `You already ${word} this gift. It was not saved twice.` };
  const problem = giftDecisionProblem(award, me);
  if (problem) return { ok: false, message: problem };
  if (Number(award.amount) !== entry.seenAmount)
    return { ok: false, message: `This gift is ${ugx(Number(award.amount))}, not ${ugx(entry.seenAmount)}. Refresh the list and decide again. Nothing was saved.` };

  const { data, error } = await supabase.rpc("christmas_gift_action", { p_action: entry.decision, p_award_id: award.id });
  if (error) throw error;
  const result = routineAnswer(data);
  if (!result.ok) return { ok: false, message: `${result.error || "The decision could not be saved"}. Nothing was saved.` };
  return {
    ok: true,
    message:
      entry.decision === "approve"
        ? `Gift of ${ugx(Number(award.amount))} approved. The wallet is credited only when the employee opens the gift.`
        : "Gift rejected. Nothing will be paid for it.",
  };
}
