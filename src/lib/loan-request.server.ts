// Asking for a staff loan from the phone, inside the open vault. The request is the same loans row the
// website's form saves, written as the signed-in caller so the database's own checks apply; the evaluation is
// the website's evaluation service; the figures and terms come from the shared rules, never from the phone.
// The business loan (two guarantors reviewed by Finance), top-ups, repayments and guarantor replies stay on
// the website.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod/v4";

import type { Database } from "@/integrations/supabase/types";

import { apiError } from "./api-route";
import type { LoanEvaluationOutput, LoanRequestDeskOutput, LoanSubmitOutput, LoanTermsOutput } from "./api-schemas/loan-request";
import { LOAN_TYPE_CONFIG } from "./loanMath";
import type { RepaymentFrequency } from "./loanMath";
import {
  LOAN_EVALUATION_FEE,
  PHONE_LOAN_TYPES,
  firstRepaymentDate,
  frequencyLabel,
  guarantorsNeeded,
  loanBlocker,
  loanEvaluationProblem,
  loanFigures,
  loanShapeProblem,
  signatureMatches,
} from "./loanRequest";
import type { LoanFigures, PhoneLoanType } from "./loanRequest";
import { riskCoverRate } from "./loanRiskCover";
import { LOAN_TERMS_VERSION, buildLoanTerms } from "./loanTerms";

type Client = SupabaseClient<Database>;
// The loan tables and routines are read through the same client without the generated types.
type Loose = SupabaseClient;
const loose = (supabase: Client) => supabase as unknown as Loose;

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;
const num = (value: unknown) => Number(value) || 0;
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kampala" });

/** A request saved again within this time, with the same figures, is answered as already sent. */
const REPEAT_MS = 2 * 60 * 1000;

export const LOAN_AGREEMENTS = (product: string) => [
  `I have read and accept all the terms and conditions of this ${product}, including interest, penalties and default consequences.`,
  "I authorise recovery from my salary, wallet, allowances and terminal benefits, including creation of a wallet overdraft where funds are short.",
  "I confirm the information in this application is true and my guarantor(s) consented to stand for me.",
];

interface Me {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  position: string | null;
  department: string | null;
  salary: number;
}

interface SavedLoan {
  id: string;
  status: string;
  defaulted: boolean;
  createdAt: string;
  amount: number;
  kind: string;
  months: number;
}

interface Candidate {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface LoanAskInput {
  kind: PhoneLoanType;
  amount: number;
  months: number;
  frequency: RepaymentFrequency;
  guarantorId?: string | undefined;
  evaluationId: string;
}

async function ownRecord(supabase: Client, userId: string): Promise<Me> {
  const { data, error } = await loose(supabase).from("employees").select("id, name, email, phone, position, department, salary").eq("auth_user_id", userId).maybeSingle();
  if (error) throw error;
  if (!data) throw apiError(403, "This account cannot use the app.");
  return { ...data, name: String(data.name ?? "").trim() || String(data.email), salary: num(data.salary) } as Me;
}

async function ownLoans(supabase: Client, me: Me): Promise<SavedLoan[]> {
  const { data, error } = await loose(supabase)
    .from("loans")
    .select("id, status, is_defaulted, created_at, loan_amount, loan_type, duration_months")
    .eq("employee_email", me.email)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: String(row.id),
    status: String(row.status),
    defaulted: row.is_defaulted === true,
    createdAt: String(row.created_at),
    amount: num(row.loan_amount),
    kind: String(row.loan_type),
    months: num(row.duration_months),
  }));
}

async function candidates(supabase: Client, me: Me): Promise<Candidate[]> {
  const { data, error } = await loose(supabase).rpc("get_guarantor_candidates");
  if (error) throw error;
  return ((data ?? []) as Candidate[]).filter((person) => String(person.email ?? "").toLowerCase() !== me.email.toLowerCase());
}

export async function loanRequestDesk(supabase: Client, userId: string): Promise<z.infer<typeof LoanRequestDeskOutput>> {
  const me = await ownRecord(supabase, userId);
  const [loans, people] = await Promise.all([ownLoans(supabase, me), candidates(supabase, me)]);
  return {
    closed: loanBlocker(loans),
    borrowerName: me.name,
    evaluationFee: LOAN_EVALUATION_FEE,
    salaryLoanMonthly: Math.floor(me.salary * 0.5),
    products: PHONE_LOAN_TYPES.map((kind) => {
      const config = LOAN_TYPE_CONFIG[kind];
      return {
        kind,
        label: config.label,
        monthlyRate: config.monthlyRate,
        maxRate: config.maxRate,
        maxMonths: config.maxMonths ?? 6,
        frequencies: config.frequencies.map((value) => ({ value, label: frequencyLabel(value) })),
        needsGuarantor: guarantorsNeeded(kind) > 0,
      };
    }),
    guarantors: people.map((person) => ({ id: String(person.id), name: String(person.name) })),
  };
}

const VERDICT: Record<string, string> = { approve: "Approved", top_up: "Top-up recommended", deny: "Not approved" };

/** Runs the website's evaluation for the caller's own request. Guarantors are not part of it. */
export async function evaluateLoan(supabase: Client, userId: string, entry: { kind: PhoneLoanType; amount: number; months: number }): Promise<z.infer<typeof LoanEvaluationOutput>> {
  const me = await ownRecord(supabase, userId);
  const blocked = loanBlocker(await ownLoans(supabase, me));
  if (blocked) return { ok: false, message: blocked, evaluation: null };
  const frequency = LOAN_TYPE_CONFIG[entry.kind].frequencies[0] ?? "monthly";
  const shape = loanShapeProblem({ type: entry.kind, requested: entry.amount, months: entry.months, frequency, salary: me.salary });
  if (shape) return { ok: false, message: shape, evaluation: null };
  const { data, error } = await supabase.functions.invoke("loan-evaluation", {
    body: { employee_email: me.email, requested_amount: entry.amount, requested_loan_type: entry.kind, requested_duration: entry.months },
  });
  const report = (data as { ok?: unknown; error?: unknown; report?: Record<string, unknown> } | null) ?? null;
  if (error || report?.ok !== true || !report.report) {
    if (error) console.error("[loan-request] evaluation failed", error);
    return { ok: false, message: typeof report?.error === "string" && report.error ? report.error : "The evaluation could not be run just now. Please try again.", evaluation: null };
  }
  const row = report.report;
  const decision = String(row["decision"]);
  const score = row["risk_score"] === null || row["risk_score"] === undefined ? null : num(row["risk_score"]);
  return {
    ok: true,
    message: decision === "deny" ? "The evaluation did not allow a loan now." : `You can ask for up to ${money(num(row["max_limit"]) || num(row["recommended_amount"]))}.`,
    evaluation: {
      id: String(row["id"]),
      decision,
      verdict: VERDICT[decision] ?? decision,
      maxLimit: num(row["max_limit"]),
      recommended: num(row["recommended_amount"]),
      riskScore: score,
      riskCoverPercent: Math.round(riskCoverRate(score) * 100),
      factors: Array.isArray(row["factors"]) ? (row["factors"] as unknown[]).map(String).slice(0, 8) : [],
      validUntil: String(row["valid_until"]),
    },
  };
}

interface Prepared {
  me: Me;
  loans: SavedLoan[];
  figures: LoanFigures;
  guarantor: Candidate | null;
  riskScore: number | null;
}

/** Every check the website's form makes, repeated from saved records. A string is why the request cannot go on. */
async function prepare(supabase: Client, userId: string, ask: LoanAskInput, now: Date, known?: { me: Me; loans: SavedLoan[] }): Promise<Prepared | string> {
  const me = known?.me ?? (await ownRecord(supabase, userId));
  const loans = known?.loans ?? (await ownLoans(supabase, me));
  const blocked = loanBlocker(loans);
  if (blocked) return blocked;
  const shape = loanShapeProblem({ type: ask.kind, requested: ask.amount, months: ask.months, frequency: ask.frequency, salary: me.salary });
  if (shape) return shape;

  const saved = await loose(supabase).from("loan_evaluations").select("id, employee_email, decision, max_limit, recommended_amount, risk_score, valid_until, created_at").eq("id", ask.evaluationId).maybeSingle();
  if (saved.error) throw saved.error;
  const row = saved.data;
  // Someone else's evaluation, or one from before the caller's latest loan, counts as none.
  const mine = row && String(row.employee_email ?? "").toLowerCase() === me.email.toLowerCase();
  const fresh = mine && !loans.some((loan) => new Date(loan.createdAt).getTime() >= new Date(String(row.created_at)).getTime());
  const evaluation = fresh ? { decision: String(row.decision), maxLimit: num(row.max_limit), recommended: num(row.recommended_amount), validUntil: String(row.valid_until) } : null;
  const unfit = loanEvaluationProblem({ type: ask.kind, requested: ask.amount }, evaluation, now);
  if (unfit) return unfit;
  const riskScore = row?.risk_score === null || row?.risk_score === undefined ? null : num(row.risk_score);

  let guarantor: Candidate | null = null;
  if (guarantorsNeeded(ask.kind) > 0) {
    if (!ask.guarantorId) return "Choose a colleague to guarantee the loan.";
    guarantor = (await candidates(supabase, me)).find((person) => String(person.id) === ask.guarantorId) ?? null;
    if (!guarantor) return "That colleague cannot be chosen as a guarantor. Please pick another.";
  }
  return { me, loans, guarantor, riskScore, figures: loanFigures({ type: ask.kind, requested: ask.amount, months: ask.months, frequency: ask.frequency, salary: me.salary, riskScore }) };
}

/** The figures and the full terms the borrower must read before signing. Saves nothing. */
export async function loanTerms(supabase: Client, userId: string, ask: LoanAskInput, now: Date = new Date()): Promise<z.infer<typeof LoanTermsOutput>> {
  const ready = await prepare(supabase, userId, ask, now);
  if (typeof ready === "string") return { ok: false, message: ready, terms: null };
  const { me, figures, guarantor } = ready;
  const product = LOAN_TYPE_CONFIG[ask.kind].label;
  const firstDue = day.format(firstRepaymentDate(now, figures.frequency));
  const sections = buildLoanTerms({
    loanTypeLabel: product,
    loanType: ask.kind,
    requestedAmount: figures.requested,
    evaluationFee: figures.evaluationFee,
    riskCoverFee: figures.riskCoverFee,
    principal: figures.principal,
    monthlyRate: figures.monthlyRate,
    dailyRate: figures.dailyRate,
    maxRate: figures.maxRate,
    durationMonths: ask.months,
    frequency: frequencyLabel(figures.frequency),
    numInstallments: figures.installments,
    installmentAmount: figures.installment,
    totalInterest: figures.interest,
    totalRepayable: figures.totalRepayable,
    firstRepaymentDate: firstDue,
    borrowerName: me.name,
    borrowerEmail: me.email,
    // A colleague's phone number is not sent to the phone.
    guarantors: guarantor ? [{ name: guarantor.name }] : [],
  });
  return {
    ok: true,
    message: "",
    terms: {
      product,
      requested: figures.requested,
      evaluationFee: figures.evaluationFee,
      riskCoverFee: figures.riskCoverFee,
      payout: figures.payout,
      principal: figures.principal,
      monthlyRate: figures.monthlyRate,
      interest: Math.ceil(figures.interest),
      totalRepayable: figures.totalRepayable,
      installments: figures.installments,
      installment: Math.ceil(figures.installment),
      repayment: frequencyLabel(figures.frequency),
      firstDue,
      guarantor: guarantor?.name ?? null,
      borrowerName: me.name,
      version: LOAN_TERMS_VERSION,
      sections,
      agreements: LOAN_AGREEMENTS(product),
    },
  };
}

function approvalCode(): string {
  const box = new Uint32Array(1);
  crypto.getRandomValues(box);
  return String(100_000 + ((box[0] ?? 0) % 900_000));
}

/** Saves the signed request as the website does, then sends the guarantor their approval code. */
export async function submitLoan(
  supabase: Client,
  userId: string,
  entry: LoanAskInput & { signature: string; seenTotal: number },
  now: Date = new Date(),
): Promise<z.infer<typeof LoanSubmitOutput>> {
  const me = await ownRecord(supabase, userId);
  const loans = await ownLoans(supabase, me);
  // A second tap or a retry after a lost answer finds the request it already saved.
  const principal = entry.amount + LOAN_EVALUATION_FEE;
  const repeat = loans.find(
    (loan) =>
      ["pending_guarantor", "pending_admin"].includes(loan.status) &&
      loan.amount === principal &&
      loan.kind === entry.kind &&
      loan.months === entry.months &&
      now.getTime() - new Date(loan.createdAt).getTime() < REPEAT_MS,
  );
  if (repeat) return { ok: true, message: "Your loan request was already sent." };

  const ready = await prepare(supabase, userId, entry, now, { me, loans });
  if (typeof ready === "string") return { ok: false, message: ready };
  const { figures, guarantor } = ready;
  if (figures.totalRepayable !== entry.seenTotal) return { ok: false, message: "The figures for this loan have changed. Please read the terms again before signing." };
  if (!signatureMatches(entry.signature, me.name)) return { ok: false, message: `Type your full name exactly as saved to sign: ${me.name}` };

  const weekly = figures.frequency === "weekly";
  const code = guarantor ? approvalCode() : null;
  const saved = await loose(supabase)
    .from("loans")
    .insert({
      employee_id: me.id,
      employee_email: me.email,
      employee_name: me.name,
      employee_phone: me.phone || "",
      loan_amount: figures.principal,
      risk_cover_rate: figures.riskCoverRate,
      risk_cover_fee: figures.riskCoverFee,
      interest_rate: figures.monthlyRate,
      daily_interest_rate: figures.dailyRate,
      total_repayable: figures.totalRepayable,
      duration_months: entry.months,
      monthly_installment: Math.ceil(figures.installment),
      weekly_installment: weekly ? Math.ceil(figures.installment) : null,
      total_weeks: weekly ? figures.totalWeeks : null,
      remaining_balance: figures.totalRepayable,
      repayment_frequency: figures.frequency,
      status: guarantor ? "pending_guarantor" : "pending_admin",
      guarantor_id: guarantor?.id ?? null,
      guarantor_email: guarantor?.email ?? null,
      guarantor_name: guarantor?.name ?? null,
      guarantor_phone: guarantor ? guarantor.phone || "" : null,
      guarantor_approval_code: code,
      guarantor_approved: false,
      guarantor2_approved: false,
      loan_type: entry.kind,
      terms_accepted: true,
      terms_accepted_at: now.toISOString(),
      terms_version: LOAN_TERMS_VERSION,
      terms_signature: entry.signature.trim(),
    })
    .select("id")
    .single();
  if (saved.error) {
    if (saved.error.code !== "P0001") throw saved.error;
    return { ok: false, message: saved.error.message };
  }

  const fees = `The ${money(figures.evaluationFee)} evaluation fee is part of the loan${figures.riskCoverFee > 0 ? ` and ${money(figures.riskCoverFee)} risk cover is taken from the payout` : ""}.`;
  if (!guarantor) return { ok: true, message: `Your ${LOAN_TYPE_CONFIG[entry.kind].label} request for ${money(entry.amount)} was sent for Admin approval. ${fees}` };

  // The saved request stands whatever happens to the notice; the guarantor also sees it when they sign in.
  let told = false;
  try {
    const notice = await supabase.functions.invoke("send-transactional-email", {
      body: {
        templateName: "loan-guarantor-code",
        recipientEmail: guarantor.email,
        idempotencyKey: `loan-guarantor-${String(saved.data.id)}`,
        templateData: { guarantorName: guarantor.name, borrowerName: me.name, loanAmount: figures.principal.toLocaleString("en-US"), duration: String(entry.months), approvalCode: code },
      },
    });
    told = !notice.error;
    if (notice.error) console.error("[loan-request] guarantor notice failed", notice.error);
  } catch (error) {
    console.error("[loan-request] guarantor notice failed", error);
  }
  return {
    ok: true,
    message: `Your request for ${money(entry.amount)} was saved. ${told ? `${guarantor.name} has been sent an approval code` : `We could not send ${guarantor.name} the approval code, so please ask them to open Loans on the website`}; once they approve, it goes to Admin. ${fees}`,
  };
}
