// What a person may change on their own profile from the phone, following the website's Settings profile form.
import { localPhone } from "./millingEntry";

export interface ProfileEdit {
  phone?: string | undefined;
  address?: string | undefined;
  emergencyContact?: string | undefined;
}

/** The values to save: the phone in the local 0XXXXXXXXX form, other fields trimmed; untouched fields are left out. */
export function profileChanges(edit: ProfileEdit): { phone?: string; address?: string; emergencyContact?: string } {
  const phone = edit.phone === undefined ? undefined : localPhone(edit.phone);
  return {
    ...(phone ? { phone } : {}),
    ...(edit.address !== undefined ? { address: edit.address.trim() } : {}),
    ...(edit.emergencyContact !== undefined ? { emergencyContact: edit.emergencyContact.trim() } : {}),
  };
}

/** Why the profile cannot be saved, or null. A phone number can be corrected but never removed: codes are sent to it. */
export function profileProblem(edit: ProfileEdit): string | null {
  if (edit.phone !== undefined && !/^0\d{9}$/.test(localPhone(edit.phone) ?? "")) return "Enter your phone number as 10 digits, starting with 0.";
  if (edit.address !== undefined && edit.address.trim().length === 0) return "Enter your address.";
  if (edit.emergencyContact !== undefined && edit.emergencyContact.trim().length === 0) return "Enter an emergency contact.";
  if (Object.keys(profileChanges(edit)).length === 0) return "Nothing was changed.";
  return null;
}
