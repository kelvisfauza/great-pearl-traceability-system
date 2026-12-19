// Whether the money vault is open on this phone. As on the website, the right PIN opens it and it closes by
// itself after five minutes without a touch. The note lives only in memory and belongs to one person, so
// closing the app, or another person signing in on the same phone, always meets a closed vault. The server
// keeps its own record of the last correct PIN, and the vault opens only when both agree.
export const VAULT_IDLE_MS = 5 * 60 * 1000;

/** Open while the last touch was under five minutes ago. */
export function stillOpen(lastActive: number, now: number): boolean {
  return lastActive > 0 && now >= lastActive && now - lastActive < VAULT_IDLE_MS;
}

let owner = "";
let lastActive = 0;

export function vaultIsOpen(who: string, now: number = Date.now()): boolean {
  return who !== "" && owner === who && stillOpen(lastActive, now);
}

export function markVaultOpen(who: string, now: number = Date.now()) {
  owner = who;
  lastActive = now;
}

/** Any touch while the vault is open pushes the automatic close further out; it never reopens a closed vault. */
export function touchVault(who: string, now: number = Date.now()) {
  if (vaultIsOpen(who, now)) lastActive = now;
}

export function closeVault() {
  owner = "";
  lastActive = 0;
}

/** Only digits, six at most, however the PIN was typed or pasted. */
export function pinDigits(text: string): string {
  return text.replace(/\D/g, "").slice(0, 6);
}

/** Why a new PIN and its repeat cannot be sent yet, or nothing when they can. */
export function pinEntryProblem(pin: string, confirm: string): string | null {
  if (pin.length !== 6 || confirm.length !== 6) return "Enter all 6 digits in both boxes.";
  if (pin !== confirm) return "The two PINs do not match.";
  return null;
}

/** Whether too many wrong tries still keep the vault shut. */
export function isLockedOut(lockedUntil: string | null, now: number = Date.now()): boolean {
  if (!lockedUntil) return false;
  const until = new Date(lockedUntil).getTime();
  return !Number.isNaN(until) && until > now;
}
