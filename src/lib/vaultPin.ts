// The Vault PIN rules the phone's vault operations share. The database routines (vault_pin_status,
// vault_verify_pin, vault_set_pin) and the vault-pin-reset service stay the single rule set, exactly as the
// website's vault gate uses them; this file only checks what is sent and puts their answers in plain words.

/** PINs the database refuses as too obvious. */
const WEAK_PINS = new Set([
  "000000", "111111", "222222", "333333", "444444", "555555",
  "666666", "777777", "888888", "999999", "123456", "654321",
]);

/** Why a new PIN cannot be used, or nothing when it can. */
export function pinProblem(pin: string): string | null {
  if (!/^[0-9]{6}$/.test(pin)) return "PIN must be exactly 6 digits.";
  if (WEAK_PINS.has(pin)) return "Please choose a less obvious PIN.";
  return null;
}

type Answer = Record<string, unknown>;
const answerOf = (data: unknown): Answer => (data && typeof data === "object" ? (data as Answer) : {});
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

function timestamp(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export interface VaultState {
  hasPin: boolean;
  lockedUntil: string | null;
  /** The server saw the right PIN within its own window; the phone's open flag alone is never trusted. */
  serverUnlocked: boolean;
}

/** The vault_pin_status answer; nothing when the routine did not answer for a signed-in person. */
export function vaultState(data: unknown, now: Date = new Date()): VaultState | null {
  const answer = answerOf(data);
  if (answer["ok"] !== true) return null;
  const lockedUntil = timestamp(answer["locked_until"]);
  return {
    hasPin: answer["has_pin"] === true,
    lockedUntil: lockedUntil && new Date(lockedUntil) > now ? lockedUntil : null,
    serverUnlocked: answer["server_unlocked"] === true,
  };
}

export interface VaultStep {
  ok: boolean;
  message: string;
  lockedUntil: string | null;
}

/** The answer of a PIN check or a PIN save, with the routine's own words when it gave any. */
export function vaultStep(data: unknown, saved: string, failed: string): VaultStep {
  const answer = answerOf(data);
  if (answer["ok"] === true) return { ok: true, message: saved, lockedUntil: null };
  return { ok: false, message: text(answer["message"]) ?? failed, lockedUntil: timestamp(answer["locked_until"]) };
}

/** What to say after asking the reset service for a free code. */
export function resetCodeOutcome(data: unknown): { ok: boolean; message: string } {
  const answer = answerOf(data);
  if (answer["ok"] !== true)
    return { ok: false, message: text(answer["message"]) ?? "Could not send a reset code. Try again shortly." };
  const texts = Number(answer["smsSent"]) || 0;
  const emails = Number(answer["emailSent"]) || 0;
  if (texts + emails === 0)
    return { ok: false, message: "A reset code was made but could not be delivered to your phone or email. Try again shortly." };
  return {
    ok: true,
    message: `Reset code sent: check your phone (${texts} text) and email (${emails}). It expires in 10 minutes.`,
  };
}

export interface RecoveryOutcome {
  ok: boolean;
  message: string;
  pin: string | null;
  fee: number;
  overdraft: boolean;
}

const money = (amount: number) => `UGX ${Math.round(amount).toLocaleString("en-US")}`;

/** What to say after the paid PIN recovery; a failure never claims whether the fee was taken. */
export function recoveryOutcome(data: unknown): RecoveryOutcome {
  const answer = answerOf(data);
  const pin = typeof answer["pin"] === "string" && /^[0-9]{6}$/.test(answer["pin"]) ? answer["pin"] : null;
  if (answer["ok"] !== true || !pin)
    return {
      ok: false,
      message:
        text(answer["message"]) ??
        "Could not recover your PIN. You were not charged if this failed before payment. Check your texts and email before trying again.",
      pin: null,
      fee: 0,
      overdraft: false,
    };
  const fee = Number(answer["fee"]) || 1000;
  const overdraft = answer["overdraft"] === true;
  return {
    ok: true,
    pin,
    fee,
    overdraft,
    message: overdraft
      ? `${money(fee)} was charged as an overdraft. Your wallet is now negative and will be repaid from your next deposits.`
      : `${money(fee)} was taken from your wallet. Your PIN was also sent by text (${Number(answer["smsSent"]) || 0}) and email (${Number(answer["emailSent"]) || 0}).`,
  };
}
