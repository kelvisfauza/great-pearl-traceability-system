// The website's calls for a new staff member's first sign-in details, lessons and credentials: the same
// operations the phone app uses, sent with the signed-in person's own session.
import { supabase } from "@/integrations/supabase/client";

async function call<T>(path: string, method: "GET" | "POST" | "PUT", body?: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error("Not signed in");
  const answer = await fetch(`/api/public/${path}`, {
    method,
    headers: { Authorization: `Bearer ${session.access_token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30000),
  });
  if (!answer.ok) throw new Error(`${path} ${answer.status}`);
  return (await answer.json()) as T;
}

export interface OnboardingField { key: string; label: string; required: boolean; kind: string; options?: string[]; hint?: string }
export interface OnboardingLesson { id: string; title: string; steps: string[]; screen: string | null; page: string | null; done: boolean }
export interface MyOnboarding {
  state: string;
  note: string | null;
  sections: { title: string; note?: string; fields: OnboardingField[] }[];
  details: Record<string, string>;
  lessons: OnboardingLesson[];
  trainingDone: boolean;
}
type Step = { ok: boolean; message: string };

export const fetchMyOnboarding = () => call<MyOnboarding>("onboarding", "GET");
export const sendMyOnboarding = (details: Record<string, string>) => call<Step>("onboarding", "POST", { details });
export const finishLesson = (id: string) => call<Step>("onboarding", "PUT", { id });
export const makeApplicantCredentials = (applicationId: string, department: string) => call<Step>("hr", "PUT", { applicationId, department });
