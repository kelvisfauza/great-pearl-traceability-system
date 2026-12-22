import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

/**
 * Shows the call screen over the lock screen on Android while a call rings or is in progress
 * (modules/lock-screen-call). The module is in the app only from the build that added it, so an older
 * installed app simply keeps the alert with Answer and Decline.
 */
type LockScreenCall = {
  setOverLock(on: boolean): Promise<void>;
  isAllowed(): Promise<boolean>;
  openSetting(): Promise<void>;
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<LockScreenCall>("LockScreenCall") : null;

/** True while a call rings or is in progress; false gives the phone its lock back. */
export function showOverLock(on: boolean): void {
  native?.setOverLock(on).catch(() => undefined);
}

/** Whether the phone lets the app open its call screen over the lock; null where that cannot be told. */
export async function lockCallAllowed(): Promise<boolean | null> {
  if (!native) return null;
  try {
    return await native.isAllowed();
  } catch {
    return null;
  }
}

/** Opens the phone's own setting for it. */
export function openLockCallSetting(): void {
  native?.openSetting().catch(() => undefined);
}
