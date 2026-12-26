// Rules for a password reset asked for in the phone app. The person proves who they are with a code sent to
// their saved phone, chooses a new password, and it takes effect only when an administrator approves.
export const RESET_PASSWORD_MIN = 6;
export const CODE_MINUTES = 10;
export const CODE_TRIES = 5;
export const CODES_PER_DAY = 5;
export const CODE_GAP_SECONDS = 120;
export const WAITING_HOURS = 72;

/** Why the new password cannot be used, or null. */
export function newPasswordProblem(password: string, again: string): string | null {
  if (password.length < RESET_PASSWORD_MIN) return `Your new password needs at least ${RESET_PASSWORD_MIN} characters.`;
  if (password.length > 72) return "Your new password is too long. Use 72 characters or fewer.";
  if (password !== again) return "The two passwords do not match.";
  return null;
}

/** A waiting request lapses by itself, so an old one is never approved by mistake. */
export function resetLapsed(requestedAt: string | null, now: Date): boolean {
  return !requestedAt || now.getTime() - new Date(requestedAt).getTime() > WAITING_HOURS * 3_600_000;
}

/** Why this administrator may not decide the request, or null. Nobody approves their own reset. */
export function decideProblem(request: { status: string; authUserId: string; requestedAt: string | null }, me: { userId: string; isAdmin: boolean }, now: Date): string | null {
  if (!me.isAdmin) return "Only an administrator can decide a password reset.";
  if (request.status !== "pending") return "This reset has already been decided.";
  if (resetLapsed(request.requestedAt, now)) return "This reset is too old. Ask the person to reset again.";
  if (request.authUserId === me.userId) return "You cannot decide your own password reset. Another administrator must do it.";
  return null;
}

/** "256772000111" reads "ending 111", so a stranger learns nothing more of the number. */
export function phoneHint(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? `ending ${digits.slice(-3)}` : null;
}
