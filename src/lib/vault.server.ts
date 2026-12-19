// The vault PIN step for the phone. Every call runs as the signed-in caller through the routines and the
// reset service the website's vault gate uses, so wrong-try limits, the 15-minute lock, weak-PIN refusal,
// reset codes and the recovery fee keep one rule set.
import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";

import { pinProblem, recoveryOutcome, resetCodeOutcome, vaultState, vaultStep } from "./vaultPin";
import type { RecoveryOutcome, VaultState, VaultStep } from "./vaultPin";

type Client = SupabaseClient<Database>;

export async function vaultStatus(supabase: Client): Promise<VaultState> {
  const { data, error } = await supabase.rpc("vault_pin_status");
  if (error) throw error;
  const state = vaultState(data);
  if (!state) throw new Error("The vault status could not be read.");
  return state;
}

/** Checks the PIN; the database counts wrong tries and locks the vault after five. */
export async function openVault(supabase: Client, pin: string): Promise<VaultStep> {
  const { data, error } = await supabase.rpc("vault_verify_pin", { p_pin: pin });
  if (error) throw error;
  return vaultStep(data, "Vault open.", "Could not check that PIN. Try again.");
}

/** Creates the first PIN, or replaces it when the current PIN or a reset code proves who is asking. */
export async function setVaultPin(
  supabase: Client,
  entry: { pin: string; currentPin?: string | undefined; resetCode?: string | undefined },
): Promise<VaultStep> {
  const problem = pinProblem(entry.pin);
  if (problem) return { ok: false, message: problem, lockedUntil: null };
  const { data, error } = await supabase.rpc("vault_set_pin", {
    p_pin: entry.pin,
    ...(entry.resetCode ? { p_reset_code: entry.resetCode } : entry.currentPin ? { p_current_pin: entry.currentPin } : {}),
  });
  if (error) throw error;
  return vaultStep(data, "Vault PIN saved. Keep it private: it protects your money.", "Could not save that PIN. Try again.");
}

/** Asks the reset service to send a free code to the caller's saved phone and email. */
export async function sendVaultResetCode(supabase: Client): Promise<{ ok: boolean; message: string }> {
  const { data, error } = await supabase.functions.invoke("vault-pin-reset", { body: {} });
  if (error) console.error("Vault reset code not sent:", error.message);
  return resetCodeOutcome(error ? null : data);
}

/** The paid recovery: the service takes the fee from the caller's wallet and returns a new PIN. */
export async function recoverVaultPin(supabase: Client): Promise<RecoveryOutcome> {
  const { data, error } = await supabase.functions.invoke("vault-pin-reset", { body: { mode: "paid_recover" } });
  if (error) console.error("Vault PIN recovery did not answer:", error.message);
  return recoveryOutcome(error ? null : data);
}
