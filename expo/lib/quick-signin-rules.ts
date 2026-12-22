// Fingerprint or face sign-in on this phone (Fauza, 22 Dec 2026). It is offered once a person has signed in
// with their password on a phone that is already approved for them, and they may skip it.

export const QUICK_NAME = "fingerprint or face";

/** Whether to offer it right after a password sign-in. */
export function offerQuickSignIn(input: {
  deviceApproved: boolean;
  phoneCanConfirm: boolean;
  /** The email it is already on for, on this phone. */
  owner: string | null;
  email: string;
  /** The email that said "Not now" on this phone. */
  skippedBy: string | null;
}): boolean {
  if (!input.deviceApproved || !input.phoneCanConfirm) return false;
  const email = input.email.trim().toLowerCase();
  if (!email) return false;
  if (input.owner?.toLowerCase() === email) return false;
  return input.skippedBy?.toLowerCase() !== email;
}

/** Whether the sign-in screen shows the fingerprint button. */
export function quickSignInReady(owner: string | null, phoneCanConfirm: boolean): boolean {
  return phoneCanConfirm && !!owner;
}

/** An approval on this phone asks for the fingerprint when it is turned on for the person approving. */
export function approvalAsksFingerprint(owner: string | null, email: string, phoneCanConfirm: boolean): boolean {
  return phoneCanConfirm && !!owner && owner.toLowerCase() === email.trim().toLowerCase();
}
