/** The website's own rule for a new password (Settings → Security): at least this many characters. */
export const PASSWORD_MIN = 6;

/** Why the password cannot be changed, or null. */
export function passwordProblem(current: string, next: string, again: string): string | null {
  if (!current) return "Enter your current password.";
  if (next.length < PASSWORD_MIN) return `Your new password needs at least ${PASSWORD_MIN} characters.`;
  if (next !== again) return "The two new passwords do not match.";
  if (next === current) return "Choose a password different from your current one.";
  return null;
}
