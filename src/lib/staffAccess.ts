// The sign-in decision shared by the phone app's session check: the same rules the website applies.

export type StaffAccess = "granted" | "code_required" | "disabled" | "no_staff_record" | "device_blocked";

export interface StaffAccountRecord {
  disabled: boolean | null;
  status: string | null;
}

export interface KnownDeviceRecord {
  is_trusted: boolean | null;
  rejected_at: string | null;
}

/**
 * `employee` is the caller's staff record (null when none exists) and `device` is this phone's saved record
 * as it was before this check (null when the phone has never been seen for this account).
 */
export function staffAccess(employee: StaffAccountRecord | null, device: KnownDeviceRecord | null): StaffAccess {
  if (!employee) return "no_staff_record";
  if (employee.disabled === true) return "disabled";
  if (employee.status && employee.status.toLowerCase() !== "active") return "disabled";
  if (device?.is_trusted === true) return "granted";
  if (device?.rejected_at) return "device_blocked";
  // A new or not-yet-approved phone always needs the verification code.
  return "code_required";
}
