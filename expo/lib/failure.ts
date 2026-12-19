import { ApiError } from "@/lib/api.gen";
import { BackendUnavailableError } from "@/lib/lovable-api";

/** The words for a failed read or save: `what` finishes "We could not …", `area` names the screen for a refusal. */
export function failureWords(error: unknown, what: string, area: string): string {
  if (error instanceof ApiError && error.status === 403) return `Your account does not have access to ${area}.`;
  if (error instanceof BackendUnavailableError) return `${area} is not available here.`;
  return `We could not ${what}. Check your connection and try again.`;
}

/** Whether the server no longer knows the session, so the sign-in checks must run again. */
export const signedOut = (error: unknown) => error instanceof ApiError && error.status === 401;
